// Boutons de la ROM raccourcis ou élargis sans jamais étirer un pixel, et curseur de choix.
import { blit, canvas, cut, type Box, type Img } from './dsImg'
import type { DsType, DsUi } from './dsUi'
import { isJohtoButton, JOHTO_BACK, JOHTO_EMPTY, JOHTO_MOVE } from './johtoDsCut'

function trim(i: Img): Img {
  let x0 = i.width, y0 = i.height, x1 = 0, y1 = 0
  for (let y = 0; y < i.height; y++)
    for (let x = 0; x < i.width; x++)
      if (i.rgba[(y * i.width + x) * 4 + 3]) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1)
      }
  return cut(i, x0, y0, x1 - x0, y1 - y0)
}

/**
 * Amène une dimension à `size` en ne retirant (ou répétant) que des lignes identiques à leur voisine,
 * prises dans les plus longues suites : coins, bords et reliefs restent pixel pour pixel.
 */
function lines(src: Img, size: number, vertical: boolean): number[] {
  const full = vertical ? src.height : src.width
  const other = vertical ? src.width : src.height
  const key = (n: number): string =>
    Array.from({ length: other }, (_, m) => {
      const o = (vertical ? n * src.width + m : m * src.width + n) * 4
      return src.rgba.subarray(o, o + 4).join(',')
    }).join(';')
  const runs: { from: number; count: number }[] = []
  let last = ''
  for (let n = 0; n < full; n++) {
    const k = key(n)
    if (k === last) runs[runs.length - 1].count++
    else runs.push({ from: n, count: 1 })
    last = k
  }
  let total = full
  while (total !== size) {
    const longest = runs.reduce((a, b) => (b.count > a.count ? b : a))
    if (total > size && longest.count === 1) throw new Error(`bouton trop petit : ${size} < ${total}`)
    const step = total > size ? -1 : 1
    longest.count += step
    total += step
  }
  return runs.flatMap((r) => Array<number>(r.count).fill(r.from))
}

function pickPixels(s: Img, xs: number[], ys: number[]): Img {
  const out = canvas(xs.length, ys.length)
  ys.forEach((sy, y) =>
    xs.forEach((sx, x) => {
      const o = (sy * s.width + sx) * 4
      out.rgba.set(s.rgba.subarray(o, o + 4), (y * xs.length + x) * 4)
    })
  )
  return out
}

export function fit(src: Img, w: number, h: number): Img {
  const s = trim(src)
  return pickPixels(s, lines(s, w, false), lines(s, h, true))
}

interface Cut { left: number[]; middle: number; rows: number[] }

const many = (n: number, count: number): number[] => Array<number>(count).fill(n)

/** Bouton réduit par choix de rangées et de colonnes de la ROM (le côté droit est le miroir du gauche). */
function pick(src: Img, w: number, platine: Cut, johto: Cut): Img {
  const s = trim(src)
  const { left, middle, rows } = isJohtoButton(s) ? johto : platine
  return pickPixels(s, [...left, ...many(middle, w - 2 * left.length), ...left.map((c) => s.width - 1 - c).reverse()], rows)
}

// Vrai bouton d'attaque : contour (1), reflet du liseré (2), liseré (1), crème clair puis foncé (14), liseré et contour (3).
const MOVE: Cut = { left: [0, 2, 8, 10, 11, 13], middle: 38, rows: [1, 3, 6, 10, 13, ...many(14, 9), ...many(40, 4), 50, 51, 53] }
// Bouton vide gris de l'écran du bas, coupé aux mêmes hauteurs.
const EMPTY: Cut = { left: [0, 2, 3, 8, 9, 10], middle: 38, rows: [1, 3, 5, 7, ...many(8, 14), 49, 50, 51] }
export const moveButton = (ui: DsUi<Img>, type: DsType | null, w: number): Img =>
  type ? pick(ui.moves.buttons[type][0], w, MOVE, JOHTO_MOVE) : pick(ui.moves.emptyButton, w, EMPTY, JOHTO_EMPTY)

// Retour : forme du menu principal en bleu, réduite de la même façon.
export const backButton = (ui: DsUi<Img>, w: number): Img =>
  pick(ui.action.chips.run, w, { left: [0, 1, 2, 3, 4, 10], middle: 40, rows: [1, 2, 4, ...many(22, 12), 44] }, JOHTO_BACK)

/** Coins du curseur à un pixel hors du bouton des quatre côtés ; `arm` raccourcit la branche verticale. */
export function cursor(ui: DsUi<Img>, dst: Img, b: Box, arm?: number): void {
  ui.action.cursor.forEach((c, i) => {
    const whole = trim(c)
    const t = arm ? fit(whole, whole.width, arm) : whole
    blit(dst, t, i % 2 ? b.x + b.w + 1 - t.width : b.x - 1, i > 1 ? b.y + b.h + 1 - t.height : b.y - 1)
  })
}
