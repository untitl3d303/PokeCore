// Lumière d'une cinématique d'Unys : quatre lumières du réglage de la zone sur les couleurs de chaque matériau.
import type { MaterialColors } from './ds3d/mdl0'

type V3 = [number, number, number]
export interface Light {
  lights: { color: number[]; dir: number[] }[]
}

/** Couleur 0-31 d'un sommet selon sa normale et les lumières allumées pour son matériau (bits 0-3). */
export function demoShade(l: Light, n: V3, mask: number, own: MaterialColors): V3 {
  const out: V3 = [...own.emission]
  l.lights.forEach(({ color, dir }, i) => {
    if (!(mask & (1 << i))) return
    const d = Math.max(0, -(dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2]))
    for (let k = 0; k < 3; k++) out[k] += (color[k] * (own.diffuse[k] * d + own.ambient[k])) / 31
  })
  return [Math.min(31, out[0]), Math.min(31, out[1]), Math.min(31, out[2])]
}
