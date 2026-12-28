// Verchamps : l'eau et ses ponts flottants, posés sur l'image de la salle en respectant le relief. Vue de dessus, une
// hauteur remonte l'image : un plateau du sud cache donc l'eau du bassin derrière lui, pixel par pixel.
import { GYM_LIFT, type GymPiece, type GymRelief } from './sinnohGymArt'

export const RELIEF_ZERO = 64 // valeur rangée pour une hauteur nulle ; 0 = rien de dessiné à ce pixel
const SURFACE = 7 // l'eau (8) et ses ponts (5) sont dessinés un peu sous la hauteur où l'on marche
const ORIGIN = 256 // place du modèle de l'eau dans la salle, en pixels

/** Profondeur d'une bande de décor : devant les personnages des rangées du nord, derrière ceux de la sienne. */
export const frontDepth = (row: number): number => (row * 16 + 8) / 1000

/** Pixels de l'eau visible à la hauteur `water` : [place dans l'image, u, v] à la suite. `map` : GymFlow.map. */
export function flowPixels(relief: Pick<GymRelief, 'x' | 'y' | 'w' | 'h'>, heights: Pixels, piece: Pick<GymPiece, 'ax' | 'ay'>, map: Pixels, water: number): number[] {
  const seen = new Uint8Array(relief.w * relief.h * 4)
  paintWater(seen, relief, heights, piece, map, water)
  const out: number[] = []
  for (let o = 0; o < seen.length; o += 4) if (seen[o + 3]) out.push(o, seen[o], seen[o + 1])
  return out
}

/** Repeint ces pixels avec la texture glissée de (du, dv) points. */
export function paintFlow(out: Uint8ClampedArray | Uint8Array, list: number[], tile: Pixels, [du, dv]: [number, number]): void {
  const at = (v: number, size: number): number => ((v % size) + size) % size
  for (let k = 0; k < list.length; k += 3) {
    const from = (at(list[k + 2] + dv, tile.h) * tile.w + at(list[k + 1] + du, tile.w)) * 4
    for (let c = 0; c < 4; c++) out[list[k] + c] = tile.data[from + c]
  }
}

export interface Pixels { data: ArrayLike<number>; w: number; h: number } // RGBA

/** Remplit `out` (RGBA, taille du relief) avec l'eau à la hauteur `water`. */
export function paintWater(out: Uint8ClampedArray | Uint8Array, relief: Pick<GymRelief, 'x' | 'y' | 'w' | 'h'>, heights: Pixels, piece: Pick<GymPiece, 'ax' | 'ay'>, image: Pixels, water: number): void {
  const left = ORIGIN - piece.ax - relief.x
  const top = ORIGIN - piece.ay - Math.round(GYM_LIFT * water) - relief.y
  const hidden = RELIEF_ZERO + water - SURFACE
  for (let y = 0; y < relief.h; y++)
    for (let x = 0; x < relief.w; x++) {
      const o = (y * relief.w + x) * 4
      const [u, v] = [x - left, y - top]
      const seen = u >= 0 && v >= 0 && u < image.w && v < image.h && heights.data[o] > 0 && heights.data[o] < hidden
      const from = seen ? (v * image.w + u) * 4 : -1
      for (let k = 0; k < 4; k++) out[o + k] = seen ? image.data[from + k] : 0
    }
}
