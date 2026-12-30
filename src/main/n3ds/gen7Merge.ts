// Ajoute les générations 6 et 7 à ce que les autres ROM ont donné (noms, taux, talents, fiches) ; sans la ROM
// d'Ultra-Soleil (ou porte fermée), tout est rendu tel quel.
import type { BattleTexts } from '@shared/battleTexts'
import type { GrowthData } from '@shared/growth'
import type { GameNames } from '@shared/names'
import type { DexEntry } from '../gbaDex'
import { titleCase } from '../gbaNames'
import { extend, withDsGrowth } from '../nds/dsMerge'
import { GEN7_FIRST, gen7Data, type Gen7Data } from './gen7Data'

/** `more` (à trous) posé sur `base` à partir de `from` ; les cases vides de `more` gardent celles de `base` */
function over<T>(base: readonly T[] | undefined, more: readonly T[], from: number): T[] {
  const out = (base ?? []).slice()
  for (let i = from; i < more.length; i++) if (more[i] !== undefined) out[i] = more[i]
  return out
}

/** garde `base` et remplit seulement ses trous */
export function fill(base: readonly string[], all: readonly string[]): string[] {
  const out = base.slice()
  for (let i = 1; i < all.length; i++) if (!out[i] && all[i]) out[i] = all[i]
  return out
}

const done = new WeakMap<object, { data: Gen7Data; out: unknown }>()
function once<T extends object>(input: T | null, make: (input: T, data: Gen7Data) => T): T | null {
  const data = input && gen7Data()
  if (!input || !data) return input
  const known = done.get(input)
  if (known?.data === data) return known.out as T
  const out = make(input, data)
  done.set(input, { data, out })
  return out
}

export const with7Names = (names: GameNames | null): GameNames | null =>
  once(names, (n, d) => ({ ...n, species: over(n.species, d.names, GEN7_FIRST), moves: fill(over(n.moves, d.moves, 560), d.allMoves), dsAbilities: over(n.dsAbilities, d.abilities, 165), dsItems: fill(n.dsItems ?? [], d.allItems) }))

export const with7Growth = (g: GrowthData | null): GrowthData | null => once(g, (growth, d) => withDsGrowth(growth, d.species, GEN7_FIRST))

export const with7Abilities = (t: BattleTexts | null): BattleTexts | null => once(t, (texts, d) => ({ ...texts, abilityNames: fill(over(texts.abilityNames, d.abilities, 165), d.allAbilities) }))

export const with7Dex = <T extends DexEntry[]>(dex: T | null): T | null =>
  once(dex, (list, d) => {
    const more: DexEntry[] = []
    d.species.forEach((s, n) => (more[n] = { category: titleCase(d.categories[n].replace(/^Pok.mon /i, '')), height: Math.round(s.height / 10), weight: s.weight, text: d.dexTexts[n] })) // Ultra-Soleil : taille en cm, ailleurs en dm
    // les trous (numéros qu'aucune autre ROM ne décrit) : fiche vide
    return Array.from(extend(list, more, GEN7_FIRST), (e) => e ?? { category: '', height: 0, weight: 0, text: '' }) as T
  })
