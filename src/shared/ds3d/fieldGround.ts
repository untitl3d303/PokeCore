// Hauteur du sol sous un point, d'après les couches des blocs chargés : la plus proche de la hauteur attendue
// (dessus ou dessous d'un pont). Calcul pur.
import type { FieldBlock } from './fieldPack'

const TILE = 16
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function fieldGroundAt(blockAt: (bx: number, bz: number) => FieldBlock | undefined, size: number, x: number, z: number, near: number): number {
  const bx = Math.floor(x / size)
  const bz = Math.floor(z / size)
  const b = blockAt(bx, bz)
  if (!b) return near
  const tx = Math.floor((x - bx * size) / TILE)
  const tz = Math.floor((z - bz * size) / TILE)
  const fx = (x - bx * size) / TILE - tx
  const fz = (z - bz * size) / TILE - tz
  const o = (tz * b.side + tx) * 4
  let best = near
  let far = Infinity
  for (let i = 0; i < b.ground.length; i++) {
    const g = b.ground[i]
    const h = mix(mix(g[o], g[o + 1], fx), mix(g[o + 2], g[o + 3], fx), fz)
    if (Math.abs(h - near) < far) { // NaN : jamais
      far = Math.abs(h - near)
      best = h
    }
  }
  return best
}

/** L'image à plat remonte de 0,6 pixel par unité de hauteur : l'inverse redonne la hauteur (au pixel près). */
export const heightOfLift = (lift: number): number => lift / 0.6
