// Boîtes de dialogue, cadre des menus, flèche d'attente et curseur.
import type { NdsRom } from '../ndsRom'
import { archive, blit, canvas, chars, drawTile, fill, paint, palette, tile4, type Img } from './gen4UiGfx'
import { isHgss } from '../hgss/hgssRom'
import { fontArrow, type DsFonts } from './gen4UiFont'
import { menuArrow } from './gen4UiSearch'

export const FRAME_COUNT = 20
const FIRST_BOX = 2
const CURSOR_TILES = 22
const FIRST_BOX_PALETTE = 25
const STANDARD_PALETTE = 24

export const frameArchive = (rom: NdsRom): Buffer[] =>
  archive(rom, ['graphic/pl_winframe.narc'], 50, { 0: 'RGCN', 2: 'RGCN', 21: 'RGCN', 22: 'RGCN', 24: 'RLCN', 44: 'RLCN' })

/** Boîte de dialogue 256x48 (style `style`, 0 à 19) : bords du style, intérieur de la couleur de fond du texte. */
export function messageBox(rom: NdsRom, fonts: DsFonts, style = 0): Img {
  const arc = frameArchive(rom)
  const tiles = chars(arc[FIRST_BOX + style])
  if (tiles.length < 18 * 32) throw new Error('cadre de dialogue incomplet')
  const p = { chars: tiles, pal: palette(arc[FIRST_BOX_PALETTE + style]), bank: 0 }
  const out = canvas(256, 48)
  fill(out, 16, 8, 216, 32, fonts.textPalette.subarray(60, 63))
  for (let col = 0; col < 32; col++) {
    const at = col < 2 ? col : col < 29 ? 2 : col - 26
    drawTile(out, p, at, col * 8, 0)
    drawTile(out, p, 12 + at, col * 8, 40)
    // La 9e tuile (milieu) n'est pas posée : c'est la fenêtre de texte.
    if (col < 2 || col >= 29) for (let row = 1; row <= 4; row++) drawTile(out, p, 6 + (col < 2 ? col : col - 26), col * 8, row * 8)
  }
  return out
}

/** Cadre des menus (OUI/NON, choix) autour d'une zone de `w` x `h` tuiles : l'image fait (w+2)*8 x (h+2)*8. */
export function menuFrame(rom: NdsRom, fonts: DsFonts, w: number, h: number): Img {
  const arc = frameArchive(rom)
  const p = { chars: chars(arc[0]), pal: palette(arc[STANDARD_PALETTE]), bank: 0 }
  const out = canvas((w + 2) * 8, (h + 2) * 8)
  fill(out, 8, 8, w * 8, h * 8, fonts.textPalette.subarray(60, 63))
  for (let y = 0; y < h + 2; y++)
    for (let x = 0; x < w + 2; x++) {
      const col = x === 0 ? 0 : x === w + 1 ? 2 : 1
      const row = y === 0 ? 0 : y === h + 1 ? 2 : 1
      if (col !== 1 || row !== 1) drawTile(out, p, row * 3 + col, x * 8, y * 8)
    }
  return out
}

/** Les trois images 16x16 de la flèche « suite », aux couleurs du cadre choisi. */
export function waitArrows(rom: NdsRom, style = 0): Img[] {
  const arc = frameArchive(rom)
  const tiles = chars(arc[CURSOR_TILES])
  const pal = palette(arc[FIRST_BOX_PALETTE + style])
  return [0, 1, 2].map((frame) => {
    const px = new Uint8Array(256)
    for (let t = 0; t < 4; t++) {
      const src = tile4(tiles, frame * 4 + t)
      for (let y = 0; y < 8; y++) px.set(src.subarray(y * 8, y * 8 + 8), ((t >> 1) * 8 + y) * 16 + (t & 1) * 8)
    }
    // Le jeu décale l'image de 3 pixels vers la gauche dans sa case.
    return blit(canvas(16, 16), paint(px, 16, pal), -3, 0)
  })
}

export function menuCursor(rom: NdsRom, fonts: DsFonts): Img {
  return paint(isHgss(rom) ? fontArrow(rom) : menuArrow(rom), 8, fonts.textPalette)
}
