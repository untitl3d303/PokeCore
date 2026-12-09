import { readFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import type { Region } from '@shared/game'
import { LAND_WEIGHTS, ROD_FIRST_SLOT, ROD_WEIGHTS, WATER_WEIGHTS, levelFor, slotFor, type WildArea, type WildKind, type WildTables } from '@shared/wild'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'
import { randomWild } from './randomizer'
import { FISH_TEXT_FALLBACK, ROD_NAMES, type FishTexts, type Rod } from '@shared/fishing'

// Textes de pêche lus dans la ROM au moment du cache (fishing.json), sinon ceux de secours.
export async function loadFishTexts(): Promise<FishTexts> {
  const rom = (await listRoms()).kanto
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

export interface Encounter {
  species: string
  level: number
}

const rnd = (n: number): number => Math.floor(Math.random() * n)

// Tirage d'un emplacement comme le jeu (Random() % 100 découpé par les poids ROM), puis niveau entre min et max.
// Pêche (0x8082880) : la canne choisit sa tranche de la table (Canne 0-1, Super Canne 2-4, Méga Canne 5-9) et ses poids.
export function rollEncounter(area: WildArea, kind: WildKind | 'fish', rand: (n: number) => number = rnd, rod: Rod = 0): { species: number; level: number; slot: number } | null {
  const weights = kind === 'fish' ? ROD_WEIGHTS[ROD_NAMES[rod]] : kind === 'water' ? WATER_WEIGHTS : LAND_WEIGHTS
  const first = kind === 'fish' ? ROD_FIRST_SLOT[ROD_NAMES[rod]] : 0
  if (area.slots.length < first + weights.length) return null
  const index = first + slotFor(weights, rand(100))
  const slot = area.slots[index]
  if (!slot || slot.species < 1) return null
  return { species: slot.species, level: levelFor(slot, rand), slot: index }
}

export async function pickEncounter(
  region: Region,
  group: number,
  index: number,
  kind: WildKind | 'fish' = 'land',
  rod: Rod = 0
): Promise<Encounter | null> {
  if (region !== 'kanto') return null
  const rom = (await listRoms())[region]
  if (!rom) return null
  let all: Record<string, WildTables>
  try {
    all = JSON.parse(
      await readFile(join(cacheDirFor(rom.sha1), 'wild.json'), 'utf-8')
    ) as Record<string, WildTables>
  } catch {
    return null
  }
  const area = all[`${group}-${index}`]?.[kind]
  if (!area) return null
  const enc = rollEncounter(area, kind, rnd, rod)
  if (!enc || enc.species > 251) return null // espèces > 251 (Hoenn) pas encore gérées
  // Random : zone = carte + type de rencontre (terre, eau, pêche, Éclate-Roc)
  const species = randomWild(`${group}-${index}:${kind}`, enc.slot, enc.species, area.slots.map((s) => s.species))
  const id = speciesId(species)
  return id ? { species: id, level: enc.level } : null
}