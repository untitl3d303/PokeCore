// Fiches des espèces utilisables par le Random (construites côté main depuis Showdown).
import { pickOne } from './rng'

export interface SpeciesInfo {
  num: number
  bst: number // somme des stats de base (« force »)
  types: string[]
  legendary: boolean
  evos: number[] // évolutions directes (dans le pool)
  prevo: number // 0 = pas de pré-évolution dans le pool
}

export interface Pool {
  list: SpeciesInfo[] // espèces qui peuvent être tirées (générations cochées)
  byNum: Map<number, SpeciesInfo> // toutes les espèces connues, tirables ou non (celles de la ROM à remplacer)
}

export function makePool(all: SpeciesInfo[], allowed?: (num: number) => boolean): Pool {
  return { list: allowed ? all.filter((s) => allowed(s.num)) : all, byNum: new Map(all.map((s) => [s.num, s])) }
}

export function bstOf(pool: Pool, num: number): number {
  return pool.byNum.get(num)?.bst ?? 400
}

// Espèce de force proche (±10 %, élargi jusqu'à trouver), hors `used`.
export function pickSimilar(pool: Pool, bst: number, r: () => number, used?: Set<number>): number {
  const free = pool.list.filter((s) => !used?.has(s.num))
  const src = free.length > 0 ? free : pool.list
  for (let w = 0.1; w < 2; w += 0.1) {
    const c = src.filter((s) => Math.abs(s.bst - bst) <= bst * w)
    if (c.length > 0) return pickOne(c, r).num
  }
  return pickOne(src, r).num
}

export function pickAny(pool: Pool, r: () => number, used?: Set<number>, filter?: (s: SpeciesInfo) => boolean): number {
  const base = filter ? pool.list.filter(filter) : pool.list
  const free = base.filter((s) => !used?.has(s.num))
  const src = free.length > 0 ? free : base.length > 0 ? base : pool.list
  return pickOne(src, r).num
}

// Lignée d'évolution à partir d'une espèce : [base, stade 1, stade 2] (première branche, tirée au hasard).
export function evoLine(pool: Pool, num: number, r: () => number): number[] {
  const line = [num]
  let cur = pool.byNum.get(num)
  while (cur && cur.evos.length > 0 && line.length < 3) {
    const next = pickOne(cur.evos, r)
    line.push(next)
    cur = pool.byNum.get(next)
  }
  return line
}

// monstre de base qui évolue deux fois (comme les starters d'origine).
export function isBasic2Evo(pool: Pool, s: SpeciesInfo): boolean {
  return s.prevo === 0 && s.evos.some((e) => (pool.byNum.get(e)?.evos.length ?? 0) > 0)
}
