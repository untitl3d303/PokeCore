// Complète les données lues dans la ROM GBA avec celles de la ROM DS, pour les numéros que la GBA ne connaît pas.
// Ce que la GBA donne n'est jamais remplacé : mêmes noms, mêmes taux qu'avant pour les monstres 1 à 386.
import type { BattleTexts } from '@shared/battleTexts'
import { NATIONAL_COUNT } from '@shared/dexOrder'
import type { GrowthData } from '@shared/growth'
import type { GameNames } from '@shared/names'
import type { DexEntry } from '../gbaDex'
import { titleCase } from '../gbaNames'
import type { NdsNames } from './ndsNames'
import type { NdsSpecies } from './ndsSpecies'

// `base` prolongé par `more` au-delà du dernier numéro de la GBA (les trous éventuels restent des trous).
export function extend<T>(base: readonly T[] | undefined, more: readonly T[], from: number): T[] {
  const out = (base ?? []).slice(0, from)
  for (let i = from; i < more.length; i++) out[i] = more[i]
  return out
}

const GBA_MOVES = 355 // attaques 0 à 354
const GBA_ABILITIES = 78 // talents 0 à 77
const MAX_EXP = 255 // la GBA range l'expérience donnée sur un octet : les valeurs DS plus hautes y sont ramenées

export function withDsNames(names: GameNames, ds: NdsNames | null): GameNames {
  if (!ds) return names
  return { ...names, species: extend(names.species, ds.species, NATIONAL_COUNT + 1), moves: extend(names.moves, ds.moves, GBA_MOVES), dsItems: ds.items, dsAbilities: ds.abilities, dsNatures: ds.natures }
}

export function withDsGrowth(g: GrowthData, ds: NdsSpecies[] | null, from = NATIONAL_COUNT + 1): GrowthData {
  if (!ds) return g
  const add = <T>(base: T[] | undefined, pick: (s: NdsSpecies) => T): T[] => extend(base, ds.map(pick), from)
  return {
    ...g,
    catchRate: add(g.catchRate, (s) => s.catchRate),
    expYield: add(g.expYield, (s) => Math.min(MAX_EXP, s.baseExp)),
    growthRate: add(g.growthRate, (s) => s.growthRate),
    eggGroups: add(g.eggGroups, (s) => s.eggGroups),
    eggCycles: add(g.eggCycles, (s) => s.hatchCycles)
  }
}

export function withDsAbilities(t: BattleTexts, ds: NdsNames | null, from = GBA_ABILITIES): BattleTexts {
  return ds ? { ...t, abilityNames: extend(t.abilityNames, ds.abilities, from) } : t
}

export function withDsDex(dex: DexEntry[], names: NdsNames | null, species: NdsSpecies[] | null, from = NATIONAL_COUNT + 1): DexEntry[] {
  if (!names || !species) return dex
  const more = species.map((s, n) => ({ category: titleCase((names.categories[n] ?? '').replace(/^Pok.mon /i, '')), height: s.height, weight: s.weight, text: names.dexTexts[n] ?? '' }))
  return extend(dex, more, from)
}
