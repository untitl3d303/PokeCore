// Image d'une boîte d'argent ou de jetons, au format des fenêtres de la console : le titre, puis la somme à droite.
import { menuBox } from './dsBoxes'
import { textW, write, type Img } from './dsImg'
import { DS_MENU, type DsUi } from './dsUi'

const INSIDE = 80 // largeur intérieure des fenêtres du jeu
const ROW = 16

export function moneyBoxImage(ui: DsUi<Img>, title: string, amount: string, left?: number, list?: string[]): Img {
  const rows = list ? list.length : title ? 2 : 1
  const w = INSIDE + 2 * DS_MENU.frame
  const skin = ui.dark ? { ...ui, frames: { ...ui.frames, menuFill: ui.dark.fill }, fonts: { ...ui.fonts, dialog: ui.dark.text } } : ui
  const out = menuBox(skin, w, rows * ROW + 2 * DS_MENU.frame)
  const font = ui.fonts.system
  if (title) write(out, font, title, DS_MENU.frame, DS_MENU.frame, skin.fonts.dialog)
  if (list) list.forEach((line, i) => write(out, font, line, DS_MENU.frame, DS_MENU.frame + i * ROW, skin.fonts.dialog))
  else write(out, font, amount, left === undefined ? w - DS_MENU.frame - textW(font, amount) : DS_MENU.frame + left, DS_MENU.frame + (rows - 1) * ROW, skin.fonts.dialog)
  return out
}
