// Calage d'un mur déplié : le décor de la ROM y déborde des cases marchables, mais pas toujours d'autant d'un côté que de
// l'autre. On mesure la bordure de chaque bord libre et on rend le décalage qui les égalise.
import type { Canvas } from './gen4Raster'

const TILE = 16
const REACH = 32 // au-delà, le décor continue : ce n'est pas un bord

/** Valeur la plus fréquente (undefined : aucune mesure). */
const usual = (list: number[]): number | undefined => {
  const count = new Map<number, number>()
  for (const v of list) count.set(v, (count.get(v) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Bordure dessinée hors des cases, en pixels, à gauche, à droite, en haut et en bas (négative : le décor manque sur
 *  la case). `painted` : un pixel du repère de la surface est-il dessiné ? `cells` : "colonne,ligne" des cases. */
export function margins(painted: (x: number, y: number) => boolean, cells: Set<string>): (number | undefined)[] {
  const sides: number[][] = [[], [], [], []]
  for (const key of cells) {
    const [cx, cy] = key.split(',').map(Number)
    ;[[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy], side) => {
      if (cells.has(`${cx + dx},${cy + dy}`)) return
      for (const along of [3, 8, 12]) {
        const at = (d: number): boolean =>
          dx ? painted(dx < 0 ? cx * TILE - d - 1 : (cx + 1) * TILE + d, cy * TILE + along) : painted(cx * TILE + along, dy < 0 ? cy * TILE - d - 1 : (cy + 1) * TILE + d)
        let d = -TILE
        while (d < REACH && at(d)) d++
        if (d > -TILE && d < REACH) sides[side].push(d)
      }
    })
  }
  return sides.map(usual)
}

export const paintedOn = (c: Canvas) => (x: number, y: number): boolean => {
  const [i, j] = [x - c.x0, y - c.y0]
  return i >= 0 && j >= 0 && i < c.w && j < c.h && c.color[(j * c.w + i) * 4 + 3] >= 200
}

/** Décalage (x, y) du décor qui égalise les bordures opposées. */
export function wallShift(c: Canvas, cells: Set<string>): [number, number] {
  const [left, right, top, bottom] = margins(paintedOn(c), cells)
  const half = (a?: number, b?: number): number => (a === undefined || b === undefined ? 0 : Math.round((a - b) / 2))
  return [half(left, right), half(top, bottom)]
}
