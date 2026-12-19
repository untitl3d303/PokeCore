// Décorations des bases secrètes : forme, permissions, règles de pose (pures, testées).
import type { PlacedDeco } from './secretBase'

export const SHAPE_DIMS: [number, number][] = [[1, 1], [2, 1], [3, 1], [4, 2], [2, 2], [1, 2], [1, 3], [2, 4], [3, 3], [3, 2]] // largeur x hauteur
export const PERM = { solidFloor: 0, passFloor: 1, behindFloor: 2, wall: 3, sprite: 4 } as const

export interface DecorDef {
  id: number
  name: string
  perm: number
  shape: number
  cat: number
  price: number
  w: number
  h: number
  tiles: number[] // blocs, ligne par ligne, de haut en bas
}

// Cases (x, y) occupées par une décoration posée : l'ancre est la case en bas à gauche.
export function cellsOf(d: DecorDef, x: number, y: number): { x: number; y: number; tile: number }[] {
  const out: { x: number; y: number; tile: number }[] = []
  for (let r = 0; r < d.h; r++) for (let c = 0; c < d.w; c++) out.push({ x: x + c, y: y - (d.h - 1) + r, tile: d.tiles[r * d.w + c] })
  return out
}

export interface GridView {
  width: number
  height: number
  behavior: (x: number, y: number) => number // comportement de la case d'origine
  walkable: (x: number, y: number) => boolean // case d'origine libre
  exit: { x: number; y: number } // case de la sortie : tout ce qui est libre doit y rester relié
}
export const BEH_FLOOR = 0
export const BEH_NORTH_WALL = 0x100 | 183

// Pose possible ? Les poupées et coussins (sprites) ne se posent pas encore ; les affiches vont sur le mur du fond ; le reste sur le sol libre.
export function canPlace(d: DecorDef, x: number, y: number, g: GridView, placed: PlacedDeco[], defs: Map<number, DecorDef>): boolean {
  if (d.perm === PERM.sprite) return false
  const taken = new Set<string>()
  for (const p of placed) {
    const pd = defs.get(p.id)
    if (pd) for (const c of cellsOf(pd, p.x, p.y)) taken.add(`${c.x},${c.y}`)
  }
  for (const c of cellsOf(d, x, y)) {
    if (c.x < 0 || c.y < 0 || c.x >= g.width || c.y >= g.height || taken.has(`${c.x},${c.y}`)) return false
    const b = g.behavior(c.x, c.y)
    if (d.perm === PERM.wall ? b !== BEH_NORTH_WALL : b !== BEH_FLOOR || !g.walkable(c.x, c.y)) return false
    if (d.perm !== PERM.wall && c.x === g.exit.x && Math.abs(c.y - g.exit.y) <= 1) return false // la sortie et la case devant restent libres
  }
  if (d.perm === PERM.wall || d.perm === PERM.passFloor) return true
  // jamais enfermé : aucune case libre ne doit être coupée de la sortie par cette pose
  const mine = new Set(cellsOf(d, x, y).map((c) => `${c.x},${c.y}`))
  const free = (cx: number, cy: number, extra: Set<string>): boolean => {
    const k = `${cx},${cy}`
    return cx >= 0 && cy >= 0 && cx < g.width && cy < g.height && !taken.has(k) && !extra.has(k) && (g.walkable(cx, cy) || (cx === g.exit.x && cy === g.exit.y))
  }
  const reach = (extra: Set<string>): number => {
    const seen = new Set<string>([`${g.exit.x},${g.exit.y}`])
    const q = [g.exit]
    while (q.length) {
      const p = q.pop()!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + dx
        const ny = p.y + dy
        const k = `${nx},${ny}`
        if (!seen.has(k) && free(nx, ny, extra)) { seen.add(k); q.push({ x: nx, y: ny }) }
      }
    }
    return seen.size
  }
  const none = new Set<string>()
  let covered = 0
  for (const k of mine) if (free(Number(k.split(',')[0]), Number(k.split(',')[1]), none)) covered++
  return reach(mine) === reach(none) - covered
}

export const decorAt = (placed: PlacedDeco[], defs: Map<number, DecorDef>, x: number, y: number): PlacedDeco | undefined =>
  placed.find((p) => {
    const d = defs.get(p.id)
    return !!d && cellsOf(d, p.x, p.y).some((c) => c.x === x && c.y === y)
  })
