// Panneaux de Platine lus dans la ROM : celui du nom de lieu à l'entrée d'une zone, et le cadre des panneaux que
// le héros lit (carte de ville, numéro de route, simple cadre). Composition en tuiles comme la console.
import { textW, write } from '../../../shared/dsImg'
import type { DsUi } from '../../../shared/dsUi'
import type { SignBoard } from '../../../shared/signBoard'
import type { NdsRom } from '../ndsRom'
import { buildDsUi } from './gen4Ui'
import { archive, blit, canvas, chars, cssColor, fill, paint, palette, tile4, type Img } from './gen4UiGfx'

// --------------------------------------------------------- nom de lieu

const POPUP_W = 17
const POPUP_H = 5
const POPUP_STYLES = 9 // paires (tuiles, palette)
const POPUP_TEXT_Y = 16

// --------------------------------------------------------- panneaux lus

export const SIGN_MAP = 0 // carte de ville à gauche
export const SIGN_ARROW = 1 // numéro de route à gauche
const BOARD_FILES = 52
const ROUTE_ICONS = 2 // après le cadre et les palettes
const CITY_ICONS = 33
const TILES_X = 32
const TILES_Y = 6

const fonts = new WeakMap<NdsRom, DsUi<Img>>()
function uiOf(rom: NdsRom): DsUi<Img> {
  let ui = fonts.get(rom)
  if (!ui) fonts.set(rom, (ui = buildDsUi(rom)))
  return ui
}

/** `style` : octet « fenêtre du nom » de l'en-tête de zone ; 0 = la zone n'affiche rien. */
export function gen4PlaceSign(rom: NdsRom, style: number, name: string): Img | null {
  if (style < 1 || style > POPUP_STYLES) return null
  const files = archive(rom, ['area_win_gra.narc'], POPUP_STYLES * 2, { 0: 'RGCN', 1: 'RLCN' })
  const tiles = chars(files[(style - 1) * 2])
  const pal = palette(files[(style - 1) * 2 + 1])
  const out = canvas(POPUP_W * 8, POPUP_H * 8)
  for (let i = 0; i < POPUP_W * POPUP_H; i++) blit(out, paint(tile4(tiles, i), 8, pal), (i % POPUP_W) * 8, Math.floor(i / POPUP_W) * 8)
  const font = uiOf(rom).fonts.system
  const width = textW(font, name)
  // même centrage que la console
  const margin = (Math.floor((width + 8) / 8) * 8 - width) >> 1
  const spare = 8 <= 4 + margin ? 0 : Math.floor(((8 - (4 + margin)) * 2 + 7) / 8)
  const box = (Math.floor((width + 8) / 8) + spare) * 8 + 8
  write(out, font, name, 4 + (width > 0 ? (box - width) >> 1 : 0), POPUP_TEXT_Y, { ink: cssColor(pal, 3), shadow: cssColor(pal, 2), paper: '' })
  return out
}

/** `type` : 0 carte de ville, 1 route, 2 et 3 cadre seul ; `icon` : dessin de la ville ou de la route. */
export function gen4SignBoard(rom: NdsRom, type: number, icon: number): SignBoard | null {
  if (type < 0 || type > 3) return null
  const files = archive(rom, ['field_board.narc'], BOARD_FILES, { 0: 'RGCN', 1: 'RLCN' })
  const frame = chars(files[0])
  const pal = palette(files[1])
  const out = canvas(TILES_X * 8, TILES_Y * 8)
  const at = (data: Buffer, n: number, tx: number, ty: number): void => void blit(out, paint(tile4(data, n), 8, pal, type), tx * 8, ty * 8)
  const pictured = type === SIGN_MAP || type === SIGN_ARROW
  const textX = pictured ? 9 : 2
  const textW8 = pictured ? 20 : 27
  const c = (type * 16 + 15) * 4
  fill(out, textX * 8, 8, textW8 * 8, 32, pal.subarray(c, c + 3))
  // colonnes du cadre : deux à gauche, le milieu répété, trois à droite
  const inner = pictured ? textX - 7 : textX
  for (let ty = 0; ty < TILES_Y; ty++) {
    const row = ty === 0 ? 0 : ty === TILES_Y - 1 ? 2 : 1
    const part = (n: number, tx: number): void => at(frame, row * 6 + n, tx, ty)
    part(0, inner - 2)
    part(1, inner - 1)
    for (let tx = inner; tx < textX + textW8; tx++) {
      if (row !== 1) part(2, tx)
      else if (pictured && tx === textX - 1) part(2, tx) // bord entre le dessin et le texte
    }
    for (let n = 0; n < 3; n++) part(3 + n, textX + textW8 + n)
  }
  if (pictured) {
    const member = (type === SIGN_MAP ? CITY_ICONS : ROUTE_ICONS) + icon
    const last = type === SIGN_MAP ? BOARD_FILES : CITY_ICONS
    if (member < last) {
      const art = chars(files[member])
      for (let i = 0; i < 24; i++) at(art, i, textX - 7 + (i % 6), 1 + Math.floor(i / 6))
    }
  }
  return {
    width: out.width,
    height: out.height,
    rgba: out.rgba,
    x: textX * 8,
    y: 8,
    textWidth: textW8 * 8,
    ink: cssColor(pal, type * 16 + 1),
    shadow: cssColor(pal, type * 16 + 2)
  }
}
