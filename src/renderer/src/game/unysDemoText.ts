// Phrase d'une cinématique d'Unys dans la fenêtre et la police de Blanc 2, à la place donnée par le script (en cases).
import { blit, canvas, write, type Img } from '@shared/dsImg'
import { menuBox } from '@shared/dsBoxes'
import { DS_DIALOG } from '@shared/dsUi'
import { dsSocleNow, type DsSkin } from './dsSkin'

/** La fenêtre entoure d'une case la zone de texte, sans sortir de l'écran de la console. */
export function demoTextImage(skin: DsSkin, text: string, x: number, y: number, w: number, h: number): Img {
  const out = canvas(256, 192)
  const [left, top] = [Math.max(0, x - 1), Math.max(0, y - 1)]
  const [right, bottom] = [Math.min(32, x + w + 1), Math.min(24, y + h + 1)]
  blit(out, menuBox(skin, (right - left) * 8, (bottom - top) * 8), left * 8, top * 8)
  text.split('\n').forEach((line, i) => write(out, skin.fonts.message, line, x * 8, y * 8 + i * DS_DIALOG.lineHeight, skin.fonts.dialog))
  return out
}

export const demoText = { skin: dsSocleNow, text: demoTextImage }
