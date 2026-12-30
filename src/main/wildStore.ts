import { johtoSafariRoll } from './johtoSafari'
import { NATIONAL_COUNT } from '@shared/dexOrder'
import { UNOWN_NUM } from '@shared/unown'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import type { Region } from '@shared/game'
import { LAND_WEIGHTS, ROCK_WEIGHTS, ROD_FIRST_SLOT, ROD_WEIGHTS, SINNOH_ROD_FIRST_SLOT, SINNOH_ROD_WEIGHTS, WATER_WEIGHTS, levelFor, slotFor, type WildArea, type WildKind, type WildTables } from '@shared/wild'
import { cacheDirFor } from './mapCache'
import { activeRom, listRoms } from './romStore'
import { randomWild } from './randomizer'
import { johtoUnownWild } from './johtoUnown'
import { isSinnoh, isJohto } from './sinnohPlay'
import { radioWild } from './johtoRadio'
import { unysEncounter } from './unysWild'
import { platinumRom } from './sinnohData'
import { platineFish } from './source/platine'
import { unysFish } from './unysSource'
import { sinnohTerrain, sinnohWild } from './nds/gen4/gen4Wild'
import { sinnohZone } from '@shared/sinnoh'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import { withMarsh } from './nds/gen4/gen4Marsh'
import { swarmOn } from './johtoSwarm'
import { withSwarm } from './sinnohSwarm'
import { withTrophy } from './nds/gen4/gen4Gifts'
import { loadSave } from './saveStore'
import { FISH_TEXT_FALLBACK, ROD_NAMES, type FishTexts, type Rod } from '@shared/fishing'

// Textes de pêche lus dans la ROM au moment du cache (fishing.json), sinon ceux de secours.
export async function loadFishTexts(): Promise<FishTexts> {
  const sinnoh = (await platineFish()) ?? (await unysFish())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return FISH_TEXT_FALLBACK
  try {
    return { ...FISH_TEXT_FALLBACK, ...(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'fishing.json'), 'utf-8')) as Partial<FishTexts>) }
  } catch {
    return FISH_TEXT_FALLBACK
  }
}

let names: Map<number, string> | null = null

function speciesId(num: number): string | null {
  if (!names) {
    names = new Map()
    for (const s of Dex.species.all()) {
      if (s.num > 0 && !s.forme && !names.has(s.num)) names.set(s.num, s.id)
    }
  }
  return names.get(num) ?? null
}

const SINNOH_COUNT = 493 // espèces de la Gen 4

export interface Encounter {
  species: string
  level: number
  kind?: import('./unysWild').UnysWildKind // Unys : sorte de rencontre tirée
  letter?: number // Zarbi des Ruines : lettre de la salle et de la place tirée
}

const rnd = (n: number): number => Math.floor(Math.random() * n)

// Tirage d'un emplacement comme le jeu (Random() % 100 découpé par les poids ROM), puis niveau entre min et max.
// Pêche (0x8082880) : la canne choisit sa tranche de la table (Canne 0-1, Super Canne 2-4, Méga Canne 5-9) et ses poids.
export function rollEncounter(area: WildArea, kind: WildKind | 'fish' | 'rock', rand: (n: number) => number = rnd, rod: Rod = 0, sinnoh = false): { species: number; level: number; slot: number } | null {
  const weights = area.weights ?? (kind === 'fish' ? (sinnoh ? SINNOH_ROD_WEIGHTS : ROD_WEIGHTS)[ROD_NAMES[rod]] : kind === 'water' ? WATER_WEIGHTS : kind === 'rock' ? ROCK_WEIGHTS : LAND_WEIGHTS)
  const first = kind === 'fish' ? (sinnoh ? SINNOH_ROD_FIRST_SLOT : ROD_FIRST_SLOT)[ROD_NAMES[rod]] : 0
  if (area.slots.length < first + weights.length) return null
  const index = first + slotFor(weights, rand(100))
  const slot = area.slots[index]
  if (!slot || slot.species < 1) return null
  return { species: slot.species, level: levelFor(slot, rand), slot: index }
}

export async function loadWild(region: Region): Promise<Record<string, WildTables> | null> {
  if (isSinnoh() || (region !== 'kanto' && region !== 'hoenn')) return null // à Sinnoh : sinnohTables
  const rom = (await listRoms())[region]
  if (!rom) return null
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'wild.json'), 'utf-8')) as Record<string, WildTables>
  } catch {
    return null
  }
}

// Sinnoh : tables lues dans la ROM DS (gardée ouverte), selon l'heure du PC.
export async function sinnohTables(group: number, index: number): Promise<WildTables | undefined> {
  try {
    const rom = await platinumRom()
    if (!rom) return undefined
    const zone = sinnohZone(group, index)
    const tables = sinnohWild(rom, zone, new Date().getHours())
    const save = await loadSave()
    const { flags, vars } = save.story
    const swarmed = swarmOn(rom, save) ? withSwarm(rom, zone, tables) : tables
    const marsh = withMarsh(rom, zone, swarmed, flags.includes(SINNOH_CLEAR)) // Grand Marais : créature du jour
    const got = withTrophy(rom, zone, marsh, { flags, vars }) // Jardin Trophée : les créatures du Manoir
    return isJohto() ? radioWild(rom, zone, got) : got
  } catch {
    return undefined
  }
}

/** Fond de combat à Sinnoh (case et zone) ; undefined sans ROM Platine lisible. */
export async function sinnohBattleTerrain(group: number, index: number, grass: boolean, onWater: boolean, beh?: number): Promise<number | undefined> {
  try {
    const rom = await platinumRom()
    return rom ? sinnohTerrain(rom, sinnohZone(group, index), grass, onWater, beh) : undefined
  } catch {
    return undefined
  }
}

// Taux de la table Éclate-Roc de la carte (absent = pas de monstre derrière les rochers).
export async function rockRate(region: Region, group: number, index: number): Promise<number | undefined> {
  if (isSinnoh()) return (await sinnohTables(group, index))?.rock?.rate
  return (await loadWild(region))?.[`${group}-${index}`]?.rock?.rate
}

let lastStep: { map: number; x: number; y: number } | null = null
/** Dernier pas du joueur (le Parc Safari tire selon la zone où l'on est). */
export const noteStep = (at: { map: number; x: number; y: number }): void => void (lastStep = at)

/** Chance (sur 100) que ça morde avec cette canne ; null : hors des consoles DS, ou lieu à part (Parc Safari). */
export async function dsRodRate(group: number, index: number, rod: Rod): Promise<number | null> {
  return isSinnoh() ? ((await sinnohTables(group, index))?.fish?.rods?.[rod] ?? null) : null
}

export async function pickEncounter(
  region: Region,
  group: number,
  index: number,
  kind: WildKind | 'fish' | 'rock' = 'land',
  rod: Rod = 0
): Promise<Encounter | null> {
  const unys = await unysEncounter(group, index, kind)
  if (unys !== undefined) return unys
  const park = await johtoSafariRoll(group, index, kind, rod, lastStep) // Parc Safari de Johto : zone sous le joueur
  if (park !== undefined) {
    const id = speciesId(park.species)
    return id ? { species: id, level: park.level } : null
  }
  const sinnoh = isSinnoh()
  const tables = sinnoh ? await sinnohTables(group, index) : (await loadWild(region))?.[`${group}-${index}`]
  const area = tables?.[kind]
  if (!area) return null
  const enc = rollEncounter(area, kind, rnd, rod, sinnoh)
  if (!enc || enc.species < 1 || enc.species > (sinnoh ? SINNOH_COUNT : NATIONAL_COUNT)) return null // numéros nationaux
  // Random : zone = carte + type de rencontre (terre, eau, pêche, Éclate-Roc)
  const species = randomWild(`${group}-${index}:${kind}`, enc.slot, enc.species, area.slots.map((s) => s.species))
  const id = speciesId(species)
  if (species === UNOWN_NUM && isJohto()) { // Ruines d'Alpha : lettre selon les puzzles, aucune rencontre avant le premier
    const letter = await johtoUnownWild(group, index)
    return id && letter !== null ? { species: id, level: enc.level, letter } : null
  }
  const pool = area.letterPool
  const letter = species === UNOWN_NUM ? (area.letters?.[enc.slot] ?? pool?.[rnd(pool.length)]) : undefined
  return id ? { species: id, level: enc.level, ...(letter === undefined ? {} : { letter }) } : null
}