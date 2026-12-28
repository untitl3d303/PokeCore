// Partie reprise sur un terrain qui a changé (Lac Colère : l'eau monte ou baisse selon le jour) : un joueur
// enfermé dans le décor est posé sur la case libre la plus proche.
import type { Spawn } from './transition'

interface Ground { width: number; height: number; collision: ArrayLike<number> }

const WALL = 1

/** La case demandée si on peut en sortir ; sinon la case libre (0 ou 3) la plus proche. */
export function rescueSpawn<T extends Spawn>(map: Ground, at: T): T {
  const { width, height, collision } = map
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height
  const wall = (x: number, y: number): boolean => !inside(x, y) || collision[y * width + x] === WALL
  if (!inside(at.x, at.y) || !wall(at.x, at.y) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => wall(at.x + dx, at.y + dy))) return at
  for (let r = 1; r < Math.max(width, height); r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== r) continue
        const x = at.x + dx, y = at.y + dy
        if (inside(x, y) && (collision[y * width + x] === 0 || collision[y * width + x] === 3)) return { ...at, x, y }
      }
  return at
}
