// Blocs du Parc Safari de Johto : règles pures (pose, paliers des jours, rencontres débloquées, appels de Baoba).
import type { Rng } from './catch'

export const MAX_BLOCKS = 30
export const DS_PLAIN_GROUND: readonly number[] = [0, 33, 164] // sol nu, sable, boue
export const WATER_FAMILY = 4

export interface BlockKind {
  model: number
  animated: boolean
  w: number
  h: number
  gendered: boolean // image selon le sexe du héros (modèle + 1 pour la fille)
  family: number // 0 aucune, 1 prairie, 2 bois, 3 rochers, 4 eau
}

/** Bloc posé : case de base dans sa zone de 32x32 ; il occupe x..x+w-1, z-h+1..z. */
export interface PlacedBlock {
  object: number
  x: number
  z: number
}

export interface UnlockTables {
  lists: number[][] // quatre listes d'objets
  order: number[][] // dix ordres de ces listes, choisis par le numéro de dresseur
}

/** Objets débloqués au niveau 0 à 4. */
export const unlockedObjects = (t: UnlockTables, trainerId: number, level: number): number[] =>
  t.order[trainerId % 10].slice(0, Math.max(0, Math.min(4, level))).flatMap((list) => t.lists[list])

export const footprint = (b: PlacedBlock, k: { w: number; h: number }): [number, number][] =>
  Array.from({ length: k.w * k.h }, (_, i): [number, number] => [b.x + (i % k.w), b.z - Math.floor(i / k.w)])

export const blockAt = (blocks: PlacedBlock[], kinds: { w: number; h: number }[], x: number, z: number): number =>
  blocks.findIndex((b) => footprint(b, kinds[b.object]).some(([px, pz]) => px === x && pz === z))

/** Cases de base possibles pour un objet posé face à (fx, fz) : il couvre cette case et s'étend devant le joueur. */
export function baseCandidates(fx: number, fz: number, dx: number, dz: number, w: number, h: number): { x: number; z: number }[] {
  const xs = dx > 0 ? [fx] : dx < 0 ? [fx - w + 1] : Array.from({ length: w }, (_, i) => fx - w + 1 + i)
  const zs = dz > 0 ? [fz + h - 1] : dz < 0 ? [fz] : Array.from({ length: h }, (_, i) => fz + i)
  return xs.flatMap((x) => zs.map((z) => ({ x, z })))
}

/** Première base dont toutes les cases conviennent ; null = pas la place. */
export function findBase(fx: number, fz: number, dx: number, dz: number, k: { w: number; h: number }, ok: (x: number, z: number) => boolean): { x: number; z: number } | null {
  return baseCandidates(fx, fz, dx, dz, k.w, k.h).find((b) => footprint({ object: 0, ...b }, k).every(([x, z]) => ok(x, z))) ?? null
}

// Rang à partir duquel un Bloc de chaque famille gagne un cran (prairie, bois, rochers, eau).
const STEPS = [[1, 5, 10, 15, 20], [2, 6, 11, 16, 21], [3, 7, 12, 17, 22], [4, 8, 13, 18, 23]]

/** Valeur d'un Bloc : 1 à 7 selon le rang de la zone (points / 10) ; 0 sans famille. */
export function blockValue(family: number, rank: number): number {
  if (!family) return 0
  const step = STEPS[family - 1].findIndex((s) => rank < s)
  return step >= 0 ? step + 1 : rank < 25 ? 6 : 7
}

export function familyTotals(blocks: PlacedBlock[], kinds: { family: number }[], points: number): number[] {
  const out = [0, 0, 0, 0]
  for (const b of blocks) {
    const family = kinds[b.object].family
    if (family) out[family - 1] = Math.min(255, out[family - 1] + blockValue(family, Math.floor(points / 10)))
  }
  return out
}

/** Les emplacements débloqués dont la condition est remplie remplacent, dans l'ordre, les premiers emplacements de base. */
export function applyExtra<T>(base: T[], extra: T[], need: number[][], totals: number[]): T[] {
  const out = [...base]
  let at = 0
  need.forEach(([t1, n1, t2, n2], i) => {
    if (at >= out.length || totals[t1 - 1] < n1 || (t2 && totals[t2 - 1] < n2)) return
    out[at++] = extra[i]
  })
  return out
}

/** Un point par jour et par numéro de zone posée (une seule fois chacun), 255 au plus. */
export function addDays(points: number[], areas: number[], days: number): number[] {
  const out = Array.from({ length: 12 }, (_, i) => points[i] ?? 0)
  for (const area of new Set(areas)) out[area] = Math.min(255, out[area] + Math.max(0, days))
  return out
}

/** Ligne (du garçon ; la fille a la suivante) de l'appel qui débloque des objets, et niveau obtenu. */
export const levelCall = (level: number): { line: number; level: number } => ({ line: level === 0 ? 6 : level >= 3 ? 10 : 8, level: Math.min(4, level + 1) })

/** Ligne de l'appel « les rencontres ont changé » pour ce nombre de zones. */
export const newsLine = (count: number): number => (count >= 6 ? 24 : 14 + 2 * (Math.max(1, count) - 1))

export const newTrainerId = (rng: Rng = Math.random): number => Math.floor(rng() * 65536)
