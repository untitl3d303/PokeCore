// Données de 7e génération pour le combat autonome : tout vient de Showdown (@pkmn/sim), les noms de Names7.
import { Dex } from '@pkmn/sim'
import type { Names7 } from '@shared/battle7Text'
import type { Forme7, NamedRef } from '@shared/battle7Types'
import type { SpeciesDetail7, SpeciesEntry7 } from '@shared/battle7Ipc'
import type { GameNames } from '@shared/names'
import { trPick } from '@shared/lang/tr'
import { TYPE_FR } from '@shared/team'

export const dex7 = Dex.forGen(7)
export type Species7 = ReturnType<typeof dex7.species.get>
export const LAST_NUM7 = 807

/** Nom d'une forme à partir du nom de l'espèce (« Méga-X », « Primo- », sinon la forme entre parenthèses). */
function formeName(base: string, forme: string): string {
  if (!forme) return base
  const mega = /^Mega(-[XY])?$/.exec(forme)
  const tail = mega?.[1]?.replace('-', ' ') ?? ''
  if (mega) return trPick(`Méga-${base}${tail}`, `Mega ${base}${tail}`)
  if (forme === 'Primal') return trPick(`Primo-${base}`, `Primal ${base}`)
  return `${base} (${forme})`
}

/** Noms : ceux de `game` (lus dans une ROM du joueur) quand ils existent, sinon l'anglais de Showdown. */
export function namesFrom(game: GameNames | null): Names7 {
  return {
    species: (id) => {
      const s = dex7.species.get(id)
      return formeName(game?.species[s.num] || (s.baseSpecies ?? s.name), s.forme)
    },
    move: (id) => {
      const m = dex7.moves.get(id)
      return (!m.isZ && game?.moves[m.num]) || m.name
    },
    ability: (id) => {
      const a = dex7.abilities.get(id)
      return game?.dsAbilities?.[a.num] || a.name
    },
    item: (id) => {
      const i = dex7.items.get(id)
      return game?.dsItems?.[i.num] || i.name
    },
    type: (t) => TYPE_FR[t.toLowerCase()] ?? t
  }
}

export const named = (kind: 'move' | 'ability' | 'item' | 'species', id: string, names: Names7): NamedRef => {
  const d = kind === 'move' ? dex7.moves.get(id) : kind === 'ability' ? dex7.abilities.get(id) : kind === 'item' ? dex7.items.get(id) : dex7.species.get(id)
  return { id: d.id, num: d.num, name: names[kind](d.id) }
}

export function formeOf(species: string, names: Names7, types?: string[]): Forme7 {
  const s = dex7.species.get(species)
  const t = [...(types ?? s.types)]
  return { species: s.id, num: s.num, forme: s.forme, types: t, typeNames: t.map((x) => names.type(x)) }
}

const usable = (x: { exists: boolean; isNonstandard?: unknown }): boolean => x.exists && !x.isNonstandard

/** Espèce ou forme qu'un joueur peut mettre dans son équipe (les formes de combat sont exclues). */
export function choosable(s: Species7): boolean {
  return usable(s) && s.num >= 1 && s.num <= LAST_NUM7 && !s.battleOnly && !s.isMega && !s.isPrimal
}

let speciesCache: Species7[] | null = null
export function allSpecies7(): Species7[] {
  return (speciesCache ??= dex7.species.all().filter(choosable))
}

/** Méga-Gemmes (et orbes) qui transforment cette espèce. */
export function megaStones(species: string): string[] {
  const s = dex7.species.get(species)
  return (s.otherFormes ?? [])
    .map((f) => dex7.species.get(f))
    .filter((f) => usable(f) && (f.isMega || f.isPrimal) && f.requiredItem)
    .map((f) => dex7.items.get(f.requiredItem!).id)
}

export const hasMega = (s: Species7): boolean => megaStones(s.id).length > 0 || s.id === 'rayquaza'

export const items7 = (names: Names7): NamedRef[] =>
  dex7.items.all().filter((i) => usable(i) && i.gen <= 7).map((i) => named('item', i.id, names))

export function abilitiesOf(species: string): string[] {
  const s = dex7.species.get(species)
  return [...new Set(Object.values(s.abilities).map((a) => dex7.abilities.get(a as string).id))].filter(Boolean)
}

const learnCache = new Map<string, string[]>()
/** Attaques légales en 7e génération : apprises d'une manière ou d'une autre jusqu'à la 7e (évolutions d'avant comprises). */
export function legalMoves7(species: string): string[] {
  const s = dex7.species.get(species)
  let out = learnCache.get(s.id)
  if (out) return out
  const set = new Set<string>()
  if (s.id === 'smeargle') for (const m of dex7.moves.all()) if (usable(m) && !m.isZ && !m.isMax) set.add(m.id)
  for (const { learnset } of dex7.species.getFullLearnset(s.id)) {
    for (const [move, sources] of Object.entries(learnset as Record<string, string[]>)) {
      if (sources.some((x) => Number.parseInt(x, 10) <= 7) && usable(dex7.moves.get(move))) set.add(move)
    }
  }
  out = [...set].sort()
  learnCache.set(s.id, out)
  return out
}

export function speciesEntry(s: Species7, names: Names7): SpeciesEntry7 {
  return { id: s.id, num: s.num, name: names.species(s.id), forme: s.forme, types: [...s.types], mega: hasMega(s) }
}

export function speciesDetail(species: string, names: Names7): SpeciesDetail7 | null {
  const s = dex7.species.get(species)
  if (!choosable(s)) return null
  return {
    ...speciesEntry(s, names),
    abilities: abilitiesOf(s.id).map((a) => named('ability', a, names)),
    moves: legalMoves7(s.id).map((id) => {
      const m = dex7.moves.get(id)
      return { ...named('move', id, names), type: m.type, category: m.category, power: m.basePower, accuracy: m.accuracy === true ? 0 : m.accuracy, pp: Math.floor((m.pp * (m.noPPBoosts ? 5 : 8)) / 5) }
    }),
    requiredItem: s.requiredItem ? named('item', s.requiredItem, names) : null,
    megaStones: megaStones(s.id).map((i) => named('item', i, names))
  }
}
