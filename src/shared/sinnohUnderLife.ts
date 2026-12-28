// Vie du Souterrain (pur) : sphères enterrées qui grossissent, pièges posés par le jeu.
// Vitesses, taille maximale, nombre et effets des pièges : d'après la console (supposé : décompilation).
import type { Rand } from './sinnohUnderDig'

export const SPHERE_MAX = 99
const GROW: [number, number][] = [[2, 1], [2, 1], [4, 3], [4, 3], [5, 5]] // [hasard, fixe] par couleur : Prisme, Pâle, Rouge, Bleue, Verte

/** Taille après `days` jours sous terre. */
export function grownSize(id: number, size: number, days: number, rand: Rand): number {
  const [range, base] = GROW[(id - 1) % 5]
  for (let d = 0; d < Math.min(99, days) && size < SPHERE_MAX; d++) size = Math.min(SPHERE_MAX, size + rand(range) + base)
  return size
}

// Seuls les pièges dont l'effet est reproduit sont posés : Fronde (1 à 4), Baliste (5 à 8), Trou (11), Grotrou (12).
const KINDS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 12]
const DIRS = ['up', 'right', 'down', 'left'] as const
export type TrapDir = (typeof DIRS)[number]

export function trapEffect(id: number): { dir: TrapDir | null; tiles: number; stun: number } {
  if (id === 11 || id === 12) return { dir: null, tiles: 0, stun: id === 11 ? 1500 : 3000 }
  return { dir: DIRS[(id - 1) % 4], tiles: id <= 4 ? 1 : 5, stun: 0 }
}

/** 0 à 5 pièges sur le sol d'un bloc, autour du groupe de points à fouiller. */
export function newTraps(blocked: boolean[], spots: number[], rand: Rand): [number, number][] {
  const out: [number, number][] = []
  if (!spots.length) return out
  const [cx, cy] = [spots[0] % 32, Math.floor(spots[0] / 32)]
  const count = rand(6)
  for (let n = 0; n < count; n++)
    for (let t = 0; t < 100; t++) {
      const x = cx + rand(20) - 10
      const y = cy + rand(20) - 10
      const c = y * 32 + x
      if (x < 0 || y < 0 || x > 31 || y > 31 || blocked[c] || out.some((o) => o[0] === c)) continue
      out.push([c, KINDS[rand(KINDS.length)]])
      break
    }
  return out
}
