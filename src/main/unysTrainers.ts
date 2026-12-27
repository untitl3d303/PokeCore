// Dresseurs d'Unys (ROM Blanc 2) au format du moteur de combat : équipe, nom, classe, argent, portrait, musiques.
// Nature, sexe, talent et valeurs individuelles sont tirés comme la 5e génération les calcule pour un dresseur.
import { Dex } from '@pkmn/dex'
import { difficultyInfo, scaleLevel } from '@shared/difficulty'
import { STAT_IDS, type StoredMon } from '@shared/mon'
import { UNYS_TRAINER } from '@shared/unysFlags'
import { PWT_ENGINE } from '@shared/unysPwt'
import { itemFromUnys } from '@shared/unysItems'
import { UNYS_BATTLE, UNYS_SPECIAL_BATTLE, UNYS_SPECIAL_WIN } from '@shared/unysSongs'
import { computeStats, createMon, createWithMoves } from './dex'
import { gameDex } from './gameData'
import { gen5ClassMusic, gen5Prize, readGen5Trainers, type Gen5Trainers } from './nds/gen5/gen5Trainers'
import { gen5TrainerBack, gen5TrainerFront } from './nds/gen5/gen5TrainerPics'
import { readNdsSpecies, type NdsSpecies } from './nds/ndsSpecies'
import type { NdsRom } from './nds/ndsRom'
import type { NdsImage } from './nds/ndsSprites'
import { encodePngRgba } from './pngRgba'
import { randomRivalSpecies, randomTrainerTeam } from './randomizer'
import { formSpecies } from './sinnohFoeMon'
import type { SinnohTrainerOptions } from './sinnohTrainers'
import { speciesId, type TrainerSetup } from './trainerBattle'
import { loadSave } from './saveStore'
import { takeUnysTraded, unysTradedLevel } from './unysTrade'
import { coverageMoveset } from './trainerMoveset'

const COUNT = 1000
const CLASSES = 256
// première fiche du rival : ses autres fiches portent le même nom
const RIVAL = 161
const PID_FEMALE_TRAINER = 0x78
const PID_MALE_TRAINER = 0x88
const HIDDEN_ABILITY = 3
const FEMALE_ONLY = 254
const NO_GENDER = 255
const NATURES = ['hardy', 'lonely', 'brave', 'adamant', 'naughty', 'bold', 'docile', 'relaxed', 'impish', 'lax', 'timid', 'hasty', 'serious', 'jolly', 'naive', 'modest', 'mild', 'quiet', 'bashful', 'rash', 'calm', 'gentle', 'sassy', 'careful', 'quirky']

export function unysTrainerId(engineId: number): number | null {
  const n = engineId - UNYS_TRAINER
  return Number.isInteger(n) && ((n >= 0 && n < COUNT) || (n >= PWT_ENGINE && n < PWT_ENGINE + CLASSES)) ? n : null
}

/** Classe d'un dresseur du moteur ; un participant du tournoi mondial n'a que la sienne (PWT_ENGINE + classe). */
export const unysClassOf = (rom: NdsRom, n: number): number | undefined => (n >= PWT_ENGINE ? n - PWT_ENGINE : readGen5Trainers(rom).trainers[n]?.cls)

/** Objets de combat que le moteur sait utiliser : soins (17 à 27) et objets de combat (55 à 62). */
export const unysFoeItem = (n: number): number | null => ((n >= 17 && n <= 27) || (n >= 55 && n <= 62) ? itemFromUnys(n) : null)

let names: { moves: Map<number, string>; abilities: Map<number, string> } | null = null
// toujours la 5e génération, quelle que soit la partie en cours au premier appel
export const gen5Names = (): NonNullable<typeof names> =>
  (names ??= {
    moves: new Map(Dex.forGen(5).moves.all().map((m) => [m.num, m.id])),
    abilities: new Map(Dex.forGen(5).abilities.all().map((a) => [a.num, a.name]))
  })

/** Personnalité d'un monstre de dresseur : la graine est avancée autant de fois que le numéro de la classe. */
export function unysFoePid(seed: number, cls: number, base: number): number {
  let x = BigInt(seed >>> 0)
  let r = seed >>> 0
  for (let j = 0; j < cls; j++) {
    x = BigInt.asUintN(64, x * 0x5d588b656c078965n + 0x269ec3n)
    r = Number(((x >> 32n) * 0x10000n) >> 32n)
  }
  return (r * 256 + base) % 0x100000000 >>> 0
}

/** Octet bas de la personnalité quand la fiche impose un sexe (1 mâle, 2 femelle) ou un talent (1, 2) ; sinon inchangé. */
export function unysPidBase(base: number, override: number, ratio: number): number {
  const gender = override & 0xf
  const ability = override >> 4
  const out = gender ? ratio + (gender === 1 ? 2 : -2) : base
  return ability === 1 ? out & ~1 : ability === 2 ? out | 1 : out
}

const species = new WeakMap<NdsRom, NdsSpecies[]>()
function speciesData(rom: NdsRom, num: number, form: number): NdsSpecies | undefined {
  let all = species.get(rom)
  if (!all) species.set(rom, (all = readNdsSpecies(rom)))
  const base = all[num]
  return (form > 0 && base?.formIndex && form < base.formCount ? all[base.formIndex + form - 1] : undefined) ?? base
}

const isLeague = (name: string): boolean => /^(Conseil 4|Maître)$/.test(name)
export const unysIsRival = (d: Gen5Trainers, n: number): boolean => d.names[n] !== '' && d.names[n] === d.names[RIVAL]

export async function unysTrainerSetup(rom: NdsRom, n: number, opts: SinnohTrainerOptions = {}): Promise<TrainerSetup | null> {
  const data = readGen5Trainers(rom)
  const t = data.trainers[n]
  if (!t || t.party.length === 0) return null
  const diff = opts.diff ?? difficultyInfo('normal')
  const cls = data.classes[t.cls] ?? ''
  const rival = unysIsRival(data, n)
  const team = randomTrainerTeam(data.trainers, data.classes, n)
  const foes: StoredMon[] = []
  // l'octet imposé par une fiche reste pour les monstres suivants, comme dans le jeu
  let pidBase = data.female?.[t.cls] ? PID_FEMALE_TRAINER : PID_MALE_TRAINER
  for (const [k, m] of t.party.entries()) {
    const rivalLine = rival ? randomRivalSpecies(m.species) : m.species
    const num = rivalLine !== m.species || !team ? rivalLine : (team[k] ?? m.species)
    const own = num === m.species
    const sid = (own ? formSpecies(num, m.form) : null) ?? speciesId(num)
    const info = speciesData(rom, num, own ? m.form : 0)
    if (!sid || !info) continue
    const level = scaleLevel(m.level, diff, opts.badges, isLeague(cls))
    const made = { growthRate: opts.rate?.(sid), perfectIvs: diff.perfectIvs }
    const known = own ? m.moves.map((x) => gen5Names().moves.get(x)).filter((x): x is string => x !== undefined) : []
    const cover = diff.coverageMoves ? await coverageMoveset(sid, level) : []
    const moves = cover.length > 0 ? cover : known
    const mon = moves.length > 0 ? createMon(sid, level, { ...made, moves }) : await createWithMoves(sid, level, made)
    if (!mon) continue
    if (m.override) pidBase = unysPidBase(pidBase, m.override, info.genderRatio)
    const pid = unysFoePid(m.ivScale + m.level + num + n, t.cls, pidBase >>> 0)
    const ratio = info.genderRatio
    const gender = ratio === NO_GENDER ? 'N' : ratio === FEMALE_ONLY || (ratio > 0 && ratio > (pid & 0xff)) ? 'F' : 'M'
    const [first, second] = info.abilities
    const slot = m.override >> 4
    const ability = slot === HIDDEN_ABILITY && info.hiddenAbility ? info.hiddenAbility : (slot ? slot === 2 : pid & 0x10000) && second ? second : first
    Object.assign(mon, { nature: NATURES[(pid >>> 8) % 25], gender, ability: gen5Names().abilities.get(ability) ?? mon.ability })
    const iv = Math.min(31, Math.floor((m.ivScale * 31) / 255))
    for (const s of STAT_IDS) if (!diff.perfectIvs || mon.ivs[s] !== 31) mon.ivs[s] = iv
    mon.friendship = mon.moves.includes('frustration') ? 0 : 255
    mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
    const held = m.item > 0 ? (gameDex.items.all().find((i) => i.num === m.item && i.gen <= 5)?.id ?? `item:${itemFromUnys(m.item)}`) : undefined
    foes.push({ ...mon, ...(held ? { heldItem: held } : {}), uid: `foe-${foes.length}`, shiny: false })
  }
  if (foes.length === 0) return null
  const given = takeUnysTraded(n)
  const kept = given === null ? undefined : (await loadSave()).unysTraded?.[given]
  if (kept) {
    const level = unysTradedLevel(kept.level)
    const made = await createWithMoves(kept.species, level, { growthRate: opts.rate?.(kept.species) })
    if (made) foes[0] = { ...made, ability: kept.ability, nature: kept.nature, gender: kept.gender, nickname: kept.nickname, uid: 'foe-0', shiny: false }
  }
  return {
    name: rival ? (opts.rivalName ?? data.names[n]) : data.names[n],
    clsName: cls,
    foes,
    prize: gen5Prize(t),
    ai: t.ai,
    cls: t.cls,
    items: t.items.map(unysFoeItem).filter((x): x is number => x !== null),
    double: t.style === 1 && foes.length >= 2,
    ...(foes.length === 3 && t.style >= 2 ? { shape: t.style === 2 ? ('triple' as const) : ('rotation' as const) } : {})
  }
}

const png = (im: NdsImage | null): string | null => (im ? encodePngRgba(im.width, im.height, Buffer.from(im.rgba)).toString('base64') : null)

/** Portrait de face (PNG en base64), null s'il n'existe pas. */
export function unysTrainerPic(rom: NdsRom, n: number): string | null {
  const data = readGen5Trainers(rom)
  const cls = unysClassOf(rom, n)
  const pic = cls === undefined || (n < PWT_ENGINE && !data.trainers[n]?.party.length) ? undefined : data.pics?.[cls]
  return pic === undefined ? null : png(gen5TrainerFront(rom, pic))
}

/** Vue de dos du héros (image 0) ou de l'héroïne (1) : bande de cinq poses, comme sinnohHeroBack. */
export const unysHeroBack = (rom: NdsRom, girl: boolean): string | null => png(gen5TrainerBack(rom, girl ? 1 : 0))

/** Musiques d'un dresseur : séquence de la rencontre (numéro de l'archive son) et nom de celle du combat. */
export function unysTrainerMusic(rom: NdsRom, n: number): { eyes: number; battle: string; win: string } {
  const cls = unysClassOf(rom, n) ?? 0
  const music = gen5ClassMusic(rom)
  const rank = music.group.get(cls) ?? -1
  return { eyes: music.eyes[cls], battle: UNYS_SPECIAL_BATTLE[rank] ?? UNYS_BATTLE.trainer, win: UNYS_SPECIAL_WIN[rank] ?? UNYS_BATTLE.trainerWin }
}
