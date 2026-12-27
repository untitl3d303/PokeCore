// Boîte de dialogue d'Unys hors du cas ordinaire : bords en pics (cri) ou en nuage (pensée), fenêtre sombre des
// messages système.
import { dialog } from './dsBoxes'
import { canvas, fill, rgb, write, type Img } from './dsImg'
import { DS_DIALOG, type DsUi } from './dsUi'

export function unysDialog(skin: DsUi<Img>, out: Img, lines: string[], style: number, arrow: number | undefined): Img {
  if (style === 3 && skin.dark) {
    fill(out, 8, 4, 240, 40, rgb(skin.dark.fill))
    const at = skin.dialogAt ?? DS_DIALOG
    lines.forEach((l, i) => write(out, skin.fonts.message, l, at.text.x, at.text.y + i * DS_DIALOG.lineHeight, skin.dark!.text))
    return out
  }
  dialog(skin, out, lines, 0, skin.frames.messages[style] ? style : 0, arrow)
  return out
}

export const UNYS_TAIL = { w: 16, h: 12, join: 5 } // `join` : points de la queue qui recouvrent le bord du cadre

/** Queue de la bulle, aux couleurs du cadre dessiné ; `top` : première ligne du cadre sous la pointe. */
export function unysTail(box: Img, at: number): { img: Img; top: number } {
  let top = 0
  while (top < box.height - 8 && !box.rgba[(top * box.width + at) * 4 + 3]) top++
  const pixel = (y: number): Uint8Array => box.rgba.subarray((y * box.width + at) * 4, (y * box.width + at) * 4 + 4)
  // le trait : le point le plus sombre du bord ; le fond : un point clair à l'intérieur
  const light = (y: number): number => pixel(y)[0] + pixel(y)[1] + pixel(y)[2]
  let edge = top
  for (let y = top + 1; y < top + 7; y++) if (pixel(y)[3] && light(y) < light(edge)) edge = y
  const { w, h } = UNYS_TAIL
  const img = canvas(w, h)
  for (let y = 0; y < h; y++) {
    const half = Math.round((y * (w / 2 - 1)) / (h - 1))
    for (let x = w / 2 - 1 - half; x <= w / 2 + half; x++) img.rgba.set(pixel(x < w / 2 - half + 1 || x > w / 2 - 2 + half ? edge : top + 8), (y * w + x) * 4)
  }
  return { img, top }
}
