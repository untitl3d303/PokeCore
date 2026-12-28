import type { Direction, MapData } from './maps'

export type TransitionRequest =
  | { kind: 'warp'; group: number; index: number; warpId: number; x: number; y: number }
  | { kind: 'pos'; group: number; index: number; x: number; y: number } // arrivée à une case précise (warp des scripts)
  | {
      kind: 'edge'
      dir: Direction
      x: number
      y: number
      offset: number
      group: number
      index: number
    }

// Place d'une carte voisine dans le repère de la carte actuelle (en cases) : son coin haut-gauche (ox, oy).
// Même règle que resolveSpawn : case de la voisine = case d'ici - décalage (haut/bas) ; pour la gauche/droite c'est y.
export function neighborOrigin(dir: Direction, offset: number, curW: number, curH: number, nbW: number, nbH: number): { ox: number; oy: number } {
  if (dir === 'up') return { ox: offset, oy: -nbH }
  if (dir === 'down') return { ox: offset, oy: curH }
  if (dir === 'left') return { ox: -nbW, oy: offset }
  return { ox: curW, oy: offset }
}

export interface Spawn {
  x: number
  y: number
}

/** Nombre de pas (sans obstacle) entre une case et une carte voisine placée en (ox, oy) ; 0 : dedans. */
export function stepsToNeighbor(n: { ox: number; oy: number; width: number; height: number }, at: Spawn): number {
  const gap = (v: number, start: number, size: number): number => Math.max(start - v, v - (start + size - 1), 0)
  return gap(at.x, n.ox, n.width) + gap(at.y, n.oy, n.height)
}

function inside(map: MapData, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height
}

function isFree(map: MapData, x: number, y: number): boolean {
  if (!inside(map, x, y)) return false
  const v = map.collision[y * map.width + x]
  return v === 0 || v === 3
}

function nearestFree(map: MapData): Spawn | null {
  const cx = Math.floor(map.width / 2)
  const cy = Math.floor(map.height / 2)
  let best: Spawn | null = null
  let bestDist = Infinity
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!isFree(map, x, y)) continue
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (d < bestDist) {
        bestDist = d
        best = { x, y }
      }
    }
  }
  return best
}

export function resolveSpawn(dest: MapData, req: TransitionRequest): Spawn | null {
  if (req.kind === 'pos') {
    return inside(dest, req.x, req.y) ? { x: req.x, y: req.y } : nearestFree(dest)
  }
  if (req.kind === 'warp') {
    const w = dest.warps[req.warpId]
    if (w && inside(dest, w.x, w.y)) return { x: w.x, y: w.y }
    return nearestFree(dest)
  }
  let x = 0
  let y = 0
  if (req.dir === 'up') {
    x = req.x - req.offset
    y = dest.height - 1
  } else if (req.dir === 'down') {
    x = req.x - req.offset
    y = 0
  } else if (req.dir === 'left') {
    x = dest.width - 1
    y = req.y - req.offset
  } else {
    x = 0
    y = req.y - req.offset
  }
  return isFree(dest, x, y) ? { x, y } : null
}
