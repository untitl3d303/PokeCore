// Cadres de PV, boîte de dialogue et cadre des menus de l'habillage DS, composés pixel par pixel.
import { blit, canvas, cut, fill, rgb, shorten, write, type Img } from './dsImg'
import {
  DS_BOXES, DS_DIALOG, DS_DIGIT, DS_EXP_TILES, DS_PART, gaugeTiles, hpTiles, levelTiles, type DsBoxKind, type DsStatus, type DsUi
} from './dsUi'

export const tile = (strip: Img, n: number, w = 1): Img => cut(strip, n * 8, 0, w * 8, 8)
export const digits = (dst: Img, strip: Img, s: string, x: number, y: number): void =>
  [...s].forEach((c, i) => c !== ' ' && blit(dst, tile(strip, c === '/' ? DS_DIGIT.slash : Number(c)), x + i * 8, y))

export interface BoxState {
  name: string
  gender: 'M' | 'F' | 'none'
  level: number
  hp: number
  bar?: number // PV « à virgule » pendant la descente : la barre les suit, les chiffres montrent `hp`
  max: number
  exp?: number // pixels remplis (0 à 96)
  status?: DsStatus
  caught?: boolean
  numbers?: boolean // en double : chiffres à la place de la barre
}

export function healthBox(ui: DsUi<Img>, kind: DsBoxKind, s: BoxState): Img {
  const at = DS_BOXES[kind]
  const out = blit(canvas(128, 64), ui.health.boxes[kind], 0, 0)
  const parts = ui.health.parts
  // la fenêtre du nom fait 64 pixels
  write(out, ui.fonts.system, shorten(ui.fonts.system, s.name, at.level.x - at.name.x), at.name.x, at.name.y, ui.health.name)
  const lv = levelTiles(s.gender)
  blit(out, tile(parts, lv.top, 2), at.level.x, at.level.y)
  blit(out, tile(parts, lv.bottom, 2), at.level.x, at.level.y + 8)
  digits(out, ui.health.digits, String(s.level), at.levelDigits.x, at.levelDigits.y)
  if (s.status) blit(out, tile(parts, DS_PART.status[s.status], 3), at.status.x, at.status.y)
  else if (s.caught && at.caught) blit(out, tile(parts, DS_PART.caught), at.caught.x, at.caught.y)
  const double = kind.startsWith('playerDouble')
  if (!(double && s.numbers)) hpTiles(s.bar ?? s.hp, s.max).forEach((n, i) => blit(out, tile(parts, n), at.hp.x + i * 8, at.hp.y))
  if (at.hpCurrent && at.hpMax && (!double || s.numbers)) {
    digits(out, ui.health.digits, String(s.hp).padStart(3, ' '), at.hpCurrent.x, at.hpCurrent.y)
    digits(out, ui.health.digits, String(s.max), at.hpMax.x, at.hpMax.y)
    if (double) blit(out, tile(parts, DS_PART.slash), at.hpMax.x - 8, at.hpMax.y)
  }
  if (at.exp) gaugeTiles(DS_PART.expFill, s.exp ?? 0, DS_EXP_TILES).forEach((n, i) => blit(out, tile(parts, n), at.exp!.x + i * 8, at.exp!.y))
  return out
}

/** La boîte de la ROM amenée à `w` pixels : le milieu (colonnes unies) est répété, rien n'est étiré. */
export function dialogBox(ui: DsUi<Img>, w: number, style = 0): Img {
  const src = ui.frames.messages[style]
  if (w === src.width) return src
  const { left, stretch, right } = DS_DIALOG.slices
  const out = canvas(w, src.height)
  const middle = cut(src, left, 0, stretch, src.height)
  for (let x = left; x < w - right; x += stretch) blit(out, middle, x, 0)
  blit(out, cut(src, 0, 0, left, src.height), 0, 0)
  blit(out, cut(src, src.width - right, 0, right, src.height), w - right, 0)
  return out
}

/** `arrow` : numéro de l'image de la flèche « suite » (0 à 2), absent = pas de flèche. */
export function dialog(ui: DsUi<Img>, dst: Img, lines: string[], y: number = DS_DIALOG.box.y, style = 0, arrow?: number): void {
  blit(dst, dialogBox(ui, dst.width, style), 0, y)
  const at = ui.dialogAt ?? DS_DIALOG
  lines.forEach((l, i) => write(dst, ui.fonts.message, l, at.text.x, y + at.text.y + i * DS_DIALOG.lineHeight, ui.fonts.dialog))
  if (arrow !== undefined) blit(dst, ui.frames.arrows[style][arrow], dst.width - (DS_DIALOG.box.w - at.arrow.x), y + at.arrow.y)
}

/** Cadre de menu : `menu` fait 3x3 tuiles de 8. */
export function menuBox(ui: DsUi<Img>, w: number, h: number): Img {
  const out = canvas(w, h)
  fill(out, 8, 8, w - 16, h - 16, rgb(ui.frames.menuFill))
  for (let y = 0; y < h; y += 8)
    for (let x = 0; x < w; x += 8) {
      const col = x === 0 ? 0 : x >= w - 8 ? 2 : 1
      const row = y === 0 ? 0 : y >= h - 8 ? 2 : 1
      if (col !== 1 || row !== 1) blit(out, cut(ui.frames.menu, col * 8, row * 8, 8, 8), x, y)
    }
  return out
}
