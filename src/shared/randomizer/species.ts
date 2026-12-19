// Remplacement des espèces : sauvages, starters (+ rival), monstre fixes.
import type { RandomOptions } from './options'
import { bstOf, evoLine, isBasic2Evo, pickAny, pickSimilar, type Pool } from './pool'
import { rng, shuffle } from './rng'

// --- Sauvages ---

// Global 1 pour 1 : chaque espèce a UN remplaçant partout (bijection ; « force similaire » possible).
export function globalWildMap(seed: number, pool: Pool, similar: boolean): Map<number, number> {
  const r = rng(seed, 'wild-global')
  const out = new Map<number, number>()
  if (!similar) {
    const to = shuffle(pool.list.map((s) => s.num), r)
    pool.list.forEach((s, i) => out.set(s.num, to[i]))
    return addOutsiders(pool, out, (_, used) => pickAny(pool, r, used))
  }
  const used = new Set<number>()
  for (const s of shuffle(pool.list, r)) {
    const n = pickSimilar(pool, s.bst, r, used)
    used.add(n)
    out.set(s.num, n)
  }
  return addOutsiders(pool, out, (bst, used) => pickSimilar(pool, bst, r, used))
}

// Espèces de la ROM hors des générations cochées : remplacées elles aussi, toutes différentes tant qu'il en reste.
function addOutsiders(pool: Pool, out: Map<number, number>, pick: (bst: number, used: Set<number>) => number): Map<number, number> {
  const used = new Set<number>()
  for (const s of pool.byNum.values()) {
    if (out.has(s.num)) continue
    if (used.size >= pool.list.length) used.clear()
    const n = pick(s.bst, used)
    used.add(n)
    out.set(s.num, n)
  }
  return out
}

// Zone 1 pour 1 : dans une zone, chaque espèce d'origine a un remplaçant distinct.
export function areaWildMap(seed: number, zone: string, originals: number[], pool: Pool, similar: boolean): Map<number, number> {
  const r = rng(seed, 'wild-area', zone)
  const used = new Set<number>()
  const out = new Map<number, number>()
  for (const o of [...new Set(originals)].sort((a, b) => a - b)) {
    const n = similar ? pickSimilar(pool, bstOf(pool, o), r, used) : pickAny(pool, r, used)
    used.add(n)
    out.set(o, n)
  }
  return out
}

// Espèce d'une rencontre sauvage. zone = « groupe-carte:type », slot = emplacement tiré, area = espèces de la zone.
export function mapWild(o: RandomOptions, pool: Pool, zone: string, slot: number, original: number, area: number[], global?: Map<number, number>): number {
  const w = o.wild
  if (w.mode === 'unchanged' || !pool.byNum.has(original)) return original
  if (w.mode === 'global') return (global ?? globalWildMap(o.seed, pool, w.similar)).get(original) ?? original
  if (w.mode === 'area') return areaWildMap(o.seed, zone, area, pool, w.similar).get(original) ?? original
  const r = rng(o.seed, 'wild', zone, slot)
  return w.similar ? pickSimilar(pool, bstOf(pool, original), r) : pickAny(pool, r)
}

// --- Starters ---

export type Starters = [number, number, number]
export const ORIGINAL_STARTERS: Starters = [1, 4, 7] // Bulbizarre, Salamèche, Carapuce
export const HOENN_STARTERS: Starters = [252, 255, 258] // Arcko, Poussifeu, Gobou (vérifié : sac du Prof. Seko)

export function chooseStarters(o: RandomOptions, pool: Pool, originals: Starters = ORIGINAL_STARTERS): Starters {
  const s = o.starters
  if (s.mode === 'unchanged') return originals
  if (s.mode === 'custom') return s.custom
  const r = rng(o.seed, 'starters')
  const used = new Set<number>()
  const filter = s.mode === 'random2evo' ? (x: Parameters<typeof isBasic2Evo>[1]) => isBasic2Evo(pool, x) : undefined
  const out = [0, 1, 2].map(() => {
    const n = pickAny(pool, r, used, filter)
    used.add(n)
    return n
  })
  return out as [number, number, number]
}

// Liste du special 354 (ordre de la ROM) avec les starters remplacés.
export function replaceStarters(romList: number[], chosen: Starters, originals: Starters = ORIGINAL_STARTERS): number[] {
  return romList.map((n) => {
    const i = originals.indexOf(n)
    return i >= 0 ? chosen[i] : n
  })
}

// Lignées d'origine (Bulbizarre->Herbizarre->Florizarre...) -> lignées tirées, même stade : pour l'équipe du rival.
export function starterLineMap(o: RandomOptions, pool: Pool, originals: Starters = ORIGINAL_STARTERS): Map<number, number> {
  const out = new Map<number, number>()
  if (o.starters.mode === 'unchanged') return out
  const chosen = chooseStarters(o, pool, originals)
  originals.forEach((base, i) => {
    const from = [base, base + 1, base + 2]
    const to = evoLine(pool, chosen[i], rng(o.seed, 'starter-line', i))
    from.forEach((f, k) => out.set(f, to[Math.min(k, to.length - 1)]))
  })
  return out
}

// --- monstre fixes (combats scriptés, cadeaux) ---

export function mapStatic(o: RandomOptions, pool: Pool, original: number): number {
  const m = o.statics.mode
  const src = pool.byNum.get(original)
  if (m === 'unchanged' || !src) return original
  const r = rng(o.seed, 'static', original)
  if (m === 'similar') return pickSimilar(pool, src.bst, r)
  if (m === 'swap') return pickAny(pool, r, undefined, (s) => s.legendary === src.legendary)
  return pickAny(pool, r)
}
