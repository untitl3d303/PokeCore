// Rencontres sauvages d'Unys : tables de la ROM selon la saison et le sol, herbe sombre à deux, et ce que le combat
// doit savoir du lieu (décor, Balls). Pendant de la partie Sinnoh de wildStore.
import { unysFrame } from './nds/gen5/unysMap'
import { areaForSeason, readGen5Areas } from './nds/gen5/gen5Areas'
import type { BallContext } from '@shared/balls'
import type { SaveData, StoredMon } from '@shared/mon'
import type { UnysClimbs } from '@shared/unysWild'
import { unysClimb } from './nds/gen5/unysClimb'
import { gen5IsNight } from './nds/gen5/gen5DayPart'
import { itemFromUnys } from '@shared/unysItems'
import { sinnohZone } from '@shared/sinnoh'
import { unysSeason } from '@shared/unysSeason'
import type { WildKind } from '@shared/wild'
import { DUSK_ANY_HOUR, UNYS_BG } from '@shared/unysBattle'
import { gameDex } from './gameData'
import { gen5Wild, GEN5_RANDOM_FORM, type Gen5WildArea, type Gen5WildTables } from './nds/gen5/gen5Wild'
import { unysBattleGround, unysTileAt, isDarkGrass } from './nds/gen5/unysGround'
import type { Gen5Tile } from './nds/gen5/gen5Land'
import { whiteZone } from './nds/gen5/gen5Version'
import { HOLLOW_ZONE } from './nds/gen5/unysHollow'
import { anySpecies } from './nds/dsFallback'
import type { NdsRom } from './nds/ndsRom'
import { unysRom } from './unysData'
import { unysWildAlly } from './unysAlly'
import type { BattleSession } from './battle'
import { scaleLevel } from '@shared/difficulty'
import { countBadges } from '@shared/coop/levelCap'
import { markSeen } from './captureSave'
import { boostedShinyOdds } from './coopState'
import { createWithMoves } from './dex'
import { canFight } from './nuzlocke'
import { currentDifficulty, shinyOddsFor } from './runStore'
import { wildShinyOdds } from './shinyHunt'
import type { WildPlace } from './sinnohWildDouble'
import { isUnys } from './sinnohPlay'
import { takeUnysWild, unysForm, unysTuned } from './unysStatic'
import { randomWild } from './randomizer'
import { speciesId } from './trainerBattle'
import { formSpecies } from './sinnohFoeMon'

/** Taches (herbe qui bouge, eau qui ondule) : tables prêtes, l'apparition sur la carte vient plus tard. */
export type UnysWildKind = WildKind | 'fish' | 'rock' | 'dark' | 'shaking' | 'ripple' | 'fishRipple'
const FISH_ALWAYS = 100
const DOUBLE_CHANCE = 40 // herbe sombre, avec deux monstres en forme
const rnd = (n: number): number => Math.floor(Math.random() * n)

type Spot = { map: number; x: number; y: number }
let last: Spot | null = null
/** Dernier pas du joueur : la case sous ses pieds choisit la table et le décor. */
export const unysStep = (at: Spot): void => void (last = at)

/** Tables d'une zone à la saison en cours. */
export const unysTables = (rom: NdsRom, group: number, index: number, season = unysSeason()): Gen5WildTables | undefined => gen5Wild(rom, whiteZone(sinnohZone(group, index)), season)

function tileHere(rom: NdsRom, group: number, index: number, water: boolean): Gen5Tile | null {
  if (last?.map !== index) return null
  try {
    return unysTileAt(rom, sinnohZone(group, index), unysSeason(), last.x, last.y, water)
  } catch (e) {
    console.error('Unys, case du joueur :', e)
    return null
  }
}

/** Sorte de la case sous le joueur, et s'il est à l'intérieur (pour le choix de la transition). */
export function unysSpotTile(rom: NdsRom, group: number, index: number, water: boolean): { tile?: number; indoors: boolean } {
  const season = unysSeason()
  const zone = unysFrame(rom, sinnohZone(group, index), season).zone
  return { tile: tileHere(rom, group, index, water)?.kind, indoors: !readGen5Areas(rom)[areaForSeason(zone.area, season)]?.outdoor }
}

export interface UnysEncounter {
  species: string
  level: number
  kind: UnysWildKind
}

/** Emplacement tiré selon ses chances, puis niveau entre ses bornes. */
export function rollUnys(area: Gen5WildArea, zone: string, rand: (n: number) => number = rnd): { species: number; form: number; level: number } | null {
  let roll = rand(100)
  const index = Math.max(0, (area.weights ?? []).findIndex((w) => (roll -= w) < 0))
  const slot = area.slots[index]
  if (!slot?.species) return null
  const [lo, hi] = [Math.min(slot.min, slot.max), Math.max(slot.min, slot.max)]
  const species = randomWild(zone, index, slot.species, area.slots.map((s) => s.species))
  const forms = gameDex.species.get(speciesId(species) ?? '').otherFormes?.length ?? 0
  const form = species !== slot.species ? 0 : slot.form === GEN5_RANDOM_FORM ? rand(forms + 1) : slot.form ?? 0
  return { species, form, level: lo + rand(hi - lo + 1) }
}

/** Rencontre tirée ; null : rien ici. `undefined` : la partie n'est pas à Unys. */
export async function unysEncounter(group: number, index: number, asked: UnysWildKind): Promise<UnysEncounter | null | undefined> {
  if (!isUnys()) return undefined
  const rom = await unysRom()
  if (!rom) return null
  const kind = asked === 'land' && isDarkGrass(tileHere(rom, group, index, false)) ? 'dark' : asked
  const area = unysTables(rom, group, index)?.[kind]
  const got = area && rollUnys(area, `${group}-${index}:${kind}`)
  const species = got && (formSpecies(got.species, got.form) ?? speciesId(got.species))
  return species ? { species, level: got.level, kind } : null
}

/** Montée de la chance, par sorte de sol ; un sol sans table n'y est pas. */
export function unysClimbs(rom: NdsRom, group: number, index: number): UnysClimbs {
  const t = unysTables(rom, group, index)
  const of = (a?: Gen5WildArea): UnysClimbs['land'] => (a?.rate ? unysClimb(rom, a.rate) : undefined)
  return { land: of(t?.land), dark: of(t?.dark), water: of(t?.water) }
}

/** Pêche : dans le jeu le taux de la table dit si ça mord. */
export async function unysBites(group: number, index: number): Promise<boolean> {
  const rom = await unysRom()
  const rate = rom ? unysTables(rom, group, index)?.fish?.rate ?? 0 : 0
  return rate >= FISH_ALWAYS || rnd(FISH_ALWAYS) <= rate
}

/** Second monstre d'une rencontre dans l'herbe sombre, ou null. */
export async function unysSecond(group: number, index: number, able: number): Promise<UnysEncounter | null> {
  const rom = able >= 2 ? await unysRom() : null
  if (!rom || !isDarkGrass(tileHere(rom, group, index, false)) || rnd(100) >= DOUBLE_CHANCE) return null
  return (await unysEncounter(group, index, 'dark')) ?? null
}

// Chances des trois objets que l'espèce peut tenir (herbe sombre : le troisième aussi)
const HELD = { plain: [50, 5, 0], dark: [50, 5, 1] }

/** Talent et objet d'un monstre sauvage ; celui qu'un script vient de demander garde sa forme et ses réglages. */
export async function unysWildTraits(mon: StoredMon, dark = false, rand: (n: number) => number = rnd, growthRate?: number): Promise<StoredMon> {
  const asked = takeUnysWild()
  if (asked) await unysForm(mon, asked, growthRate)
  await ownTraits(mon, dark, rand)
  if (asked) unysTuned(mon, asked)
  return mon
}

/** Talent (un des deux ordinaires) et objet tenu, d'après la fiche de l'espèce. */
async function ownTraits(mon: StoredMon, dark: boolean, rand: (n: number) => number): Promise<StoredMon> {
  const sp = gameDex.species.get(mon.species)
  if (sp.abilities[1] && rand(2)) mon.ability = sp.abilities[1]
  const items = (await anySpecies())?.[sp.num]?.items
  if (!items) return mon
  let roll = rand(100)
  const at = items[0] && items[0] === items[1] ? 0 : HELD[dark ? 'dark' : 'plain'].findIndex((c) => (roll -= c) < 0)
  if (at >= 0 && items[at]) mon.heldItem = `item:${itemFromUnys(items[at])}`
  return mon
}

/** Fond du combat : type de lieu et terrain de la ROM en un seul nombre (voir unysBg). */
export async function unysBackground(group: number, index: number, water: boolean): Promise<number | undefined> {
  const rom = isUnys() ? await unysRom() : null
  if (!rom) return undefined
  // Trouée Cachée : son combat demande son propre fond (drapeau 0x200 de la commande, lu dans la référence)
  if (whiteZone(sinnohZone(group, index)) === HOLLOW_ZONE) return UNYS_BG.pack(6, 5)
  const tile = tileHere(rom, group, index, water)
  const { bg, terrain } = unysBattleGround(rom, sinnohZone(group, index), tile)
  return UNYS_BG.pack(bg, water && !tile ? UNYS_BG.water : terrain)
}

export async function unysBallContext(save: SaveData, group: number, index: number, water: boolean, species: string): Promise<BallContext> {
  const bg = UNYS_BG.unpack((await unysBackground(group, index, water)) ?? 0).bg
  const indoors = !UNYS_BG.open.includes(bg)
  const rom = await unysRom()
  return {
    dark: DUSK_ANY_HOUR.includes(bg) || (!indoors && !!rom && gen5IsNight(rom, unysSeason(), new Date().getHours())),
    water,
    caught: save.dex.caught.includes(gameDex.species.get(species).num),
    owned: [...save.dex.caught],
    gen5: { darkGrass: !!rom && !water && isDarkGrass(tileHere(rom, group, index, false)), owned: save.dex.caught.length }
  }
}

/** Effet du premier de l'équipe sur la chance de rencontre : talents, puis objets qui éloignent. */
const MORE = ['illuminate', 'arenatrap', 'noguard']
const LESS = ['stench', 'whitesmoke', 'quickfeet']
const AWAY = [224, 320].map((n) => `item:${itemFromUnys(n)}`) // Rune Purifiante et Encens Pur (numéros de la ROM)
export function unysRate(lead: StoredMon | undefined): number {
  if (!lead || lead.egg !== undefined) return 1
  if (lead.heldItem && AWAY.includes(lead.heldItem)) return 2 / 3
  const ability = gameDex.abilities.get(lead.ability).id
  return MORE.includes(ability) ? 2 : LESS.includes(ability) ? 0.5 : 1
}

/** Adversaires d'un combat sauvage : un seul, ou deux dans l'herbe sombre et tant qu'un partenaire suit.
 * `pair` : sorte de la rencontre si un partenaire peut s'en mêler (pas un monstre posé par un script). */
export async function unysWildFoes(session: BattleSession, save: SaveData, at: WildPlace, pair?: UnysWildKind): Promise<StoredMon[]> {
  const able = save.party.filter((p) => canFight(p)).length
  const ally = pair ? await unysWildAlly(save) : null
  const enc = ally ? await unysEncounter(at.group, at.index, pair!) : at.blocked ? null : await unysSecond(at.group, at.index, able)
  if (!enc) return [at.foe]
  const level = scaleLevel(enc.level, currentDifficulty(), countBadges((f) => save.story.flags.includes(f), save.region))
  const odds = boostedShinyOdds(wildShinyOdds(save, enc.species, shinyOddsFor(save.shinyOdds)))
  const second = await createWithMoves(enc.species, level, { growthRate: at.rate?.(enc.species), shinyOdds: odds })
  if (!second) return [at.foe]
  await unysWildTraits(second, true)
  markSeen(save, second.species, second)
  session.doubles = true
  session.wildPair = true // la Ball ne part que sur le dernier debout, avec ou sans partenaire
  session.partner = ally
  return [at.foe, second]
}
