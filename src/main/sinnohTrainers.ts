// Dresseurs de Sinnoh (ROM Platine) au format du moteur de combat : équipe, nom, classe, argent, portrait.
import { dsTowerClassOf } from '@shared/sinnohFrontier'
import { difficultyInfo, scaleLevel, type DifficultyInfo } from '@shared/difficulty'
import type { StoredMon } from '@shared/mon'
import { computeStats, createMon, createWithMoves } from './dex'
import { itemFromDs } from '@shared/sinnohItems'
import { foeRoll, foeTraits, formSpecies, overridePidGender } from './sinnohFoeMon'
import { gen4Species } from './nds/gen4/gen4GameData'
import { dsMoveId } from './source/sinnohLearn'
import { hgssHeroPic } from './nds/hgss/hgssHeroPic'
import { gameDex } from './gameData'
import { dsWord } from './nds/dsLang'
import type { NdsRom } from './nds/ndsRom'
import { isHgss } from './nds/hgss/hgssRom'
import { readLeague } from './nds/gen4/gen4League'
import { readDsTrainers, type DsTrainers } from './nds/gen4/gen4TrainerData'
import { trainerImage } from './nds/gen4/gen4Trainers'
import { encodePngRgba } from './pngRgba'
import { randomRivalSpecies, randomTrainerTeam } from './randomizer'
import { speciesId, type TrainerSetup } from './trainerBattle'
import { coverageMoveset } from './trainerMoveset'
import { trainerCapsule } from './nds/gen4/gen4SealFx'

/** Sceaux du dresseur ; capsules illisibles : aucun. */
function foeSeals(rom: Parameters<typeof trainerCapsule>[0], id: number): ReturnType<typeof trainerCapsule> {
  try {
    return trainerCapsule(rom, id)
  } catch (e) {
    console.error('[sceaux] capsules des dresseurs', e)
    return []
  }
}

// Objets utilisés en combat : soins (Potion à Total Soin, 17 à 27) et objets de combat (Défense Spéc. à Attaque
// Spéciale +, 55 à 62), sous leur numéro du Sac
export const foeItem = (ds: number): number | null => ((ds >= 17 && ds <= 27) || (ds >= 55 && ds <= 62) ? itemFromDs(ds) : null)

/** Objet tenu DS -> identifiant du simulateur ; undefined si le moteur ne le connaît pas (objets de la 4e génération). */
export function heldFromDs(num: number): string | undefined {
  if (num <= 0) return undefined
  return gameDex.items.all().find((i) => i.num === num && i.gen <= 3)?.id
}

export interface SinnohTrainerOptions {
  diff?: DifficultyInfo
  badges?: number
  rivalName?: string
  rate?: (species: string) => number | undefined
}

/** Classe d'un Champion, du Conseil 4 ou du Maître : bonus de niveau de la Ligue. */
const isLeague = (rom: NdsRom, name: string): boolean => dsWord(rom)(/^(Conseil 4|Maître)$/, /^(Elite Four|Champion)$/).test(name)

/** Rival : le nom de ses fiches est le même que celui de sa première (fiche 248, combat de la Route 203). */
const rivalName = (d: DsTrainers): string => d.names[248]

export async function sinnohTrainerSetup(rom: NdsRom, id: number, opts: SinnohTrainerOptions = {}): Promise<TrainerSetup | null> {
  const data = readDsTrainers(rom)
  const t = data.trainers[id]
  if (!t || t.party.length === 0) return null
  const diff = opts.diff ?? difficultyInfo('normal')
  const cls = data.classes[t.cls] ?? ''
  const hgss = isHgss(rom) // Johto : le rival a sa classe à lui
  const rival = data.names[id] !== '' && (hgss ? cls === 'Rival' : data.names[id] === rivalName(data))
  const team = randomTrainerTeam(data.trainers, data.classes, id)
  const species = gen4Species(rom)
  const female = data.female?.[t.cls] ?? false
  const foes: StoredMon[] = []
  let pidGender: number | undefined // HeartGold : un sexe ou un talent imposé vaut aussi pour les suivants
  for (const [k, m] of t.party.entries()) {
    const rivalLine = rival ? randomRivalSpecies(m.species) : m.species
    const num = rivalLine !== m.species || !team ? rivalLine : (team[k] ?? m.species)
    // forme de la fiche (Ceriflor de l'est, Cheniselle sable...) ; au Random l'espèce tirée prend sa forme de base
    const sid = (num === m.species ? formSpecies(num, m.form) : null) ?? speciesId(num)
    if (!sid) continue
    const level = scaleLevel(m.level, diff, opts.badges, isLeague(rom, cls))
    const made = { growthRate: opts.rate?.(sid), perfectIvs: diff.perfectIvs }
    const known = num === m.species ? m.moves.map(dsMoveId).filter((x): x is string => x !== null) : []
    const cover = diff.coverageMoves ? await coverageMoveset(sid, level) : []
    const moves = cover.length > 0 ? cover : known
    const mon = moves.length > 0 ? createMon(sid, level, { ...made, moves }) : await createWithMoves(sid, level, made)
    if (!mon) continue
    // nature, sexe, talent et IV de la ROM ; les IV parfaits de la difficulté restent
    if (m.override) pidGender = overridePidGender(pidGender ?? (female ? 120 : 136), m.override, species[num]?.genderRatio)
    const roll = foeRoll({ ivScale: m.ivScale, level: m.level, species: num, trainer: id, cls: t.cls, female, pidGender })
    const traits = species[num] ? foeTraits(roll.pid, species[num]) : null
    if (traits) Object.assign(mon, { nature: traits.nature, gender: traits.gender, ability: traits.ability ?? mon.ability, friendship: species[num].friendship })
    for (const s of Object.keys(mon.ivs) as (keyof typeof mon.ivs)[]) if (!diff.perfectIvs || mon.ivs[s] !== 31) mon.ivs[s] = roll.ivs[s]
    if (hgss) mon.friendship = mon.moves.includes('frustration') ? 0 : 255
    mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
    const held = heldFromDs(m.item) ?? (m.item > 0 ? `item:${itemFromDs(m.item)}` : undefined)
    const seals = m.capsule ? foeSeals(rom, m.capsule) : []
    foes.push({ ...mon, ...(held ? { heldItem: held } : {}), ...(seals.length ? { seals } : {}), uid: `foe-${foes.length}`, shiny: false })
  }
  if (foes.length === 0) return null
  const last = t.party[t.party.length - 1].level
  return {
    name: rival ? (opts.rivalName ?? data.names[id]) : data.names[id],
    clsName: cls,
    foes,
    prize: last * 4 * (data.prizeMul?.[t.cls] ?? 4) * (t.double ? 2 : 1),
    ai: t.ai, // drapeaux de la fiche, suivis par l'IA de Sinnoh (sinnohAi.ts)
    cls: t.cls,
    items: t.items.map(foeItem).filter((x): x is number => x !== null),
    double: t.double && foes.length >= 2
  }
}

/** Nom du Champion de chaque badge (dans l'ordre des badges). */
export function sinnohGymLeaders(rom: NdsRom): string[] {
  const { names } = readDsTrainers(rom)
  return Array.from({ length: 8 }, (_, i) => names[readLeague(rom).leaders[i]] ?? '')
}

/** Portrait du dresseur (PNG en base64), null s'il n'existe pas. */
export function sinnohTrainerPic(rom: NdsRom, id: number): string | null {
  const t = readDsTrainers(rom).trainers[id]
  const hero = isHgss(rom) ? hgssHeroPic(rom, id) : undefined
  const cls = dsTowerClassOf(id) ?? t?.cls // Tour de Combat : portrait de la classe
  const img = hero !== undefined ? hero : cls !== undefined ? trainerImage(rom, cls) : null
  return img ? encodePngRgba(img.width, img.height, Buffer.from(img.rgba)).toString('base64') : null
}

