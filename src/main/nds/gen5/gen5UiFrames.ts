// Cadres des fenêtres de la 5e génération (a/0/0/5) posés comme le jeu : bulle de dialogue (trois bords), cadre
// des menus, panneaux (quatre styles) et flèche « suite ». Couleurs : palettes du même dossier et de la police.
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, chars, drawTile, fill, palette, tile4, type Img } from '../gen4/gen4UiGfx'

const FRAME_ARCHIVE = 'a/0/0/5'
const FILE = { talkPalette: 0, signPalette: 1, menuPalette: 3, talk: 5, sign: 6, menu: 8, arrow: 11 } as const
export const SIGN_STYLES = 4
const FILL = 15 // couleur de fond des fenêtres, dans la palette de leur contenu
const H = 0x400
const V = 0x800

export interface FrameFiles {
  talk: Buffer
  talkPal: Uint8Array
  sign: Buffer
  signPal: Uint8Array
  menu: Buffer
  menuPal: Uint8Array
  arrow: Buffer
}

export function frameFiles(rom: NdsRom): FrameFiles {
  const arc = rom.narc(FRAME_ARCHIVE).map(unpacked)
  if (arc.length !== 12) throw new Error('archive des cadres inattendue')
  const out = {
    talk: chars(arc[FILE.talk]),
    talkPal: palette(arc[FILE.talkPalette]),
    sign: chars(arc[FILE.sign]),
    signPal: palette(arc[FILE.signPalette]),
    menu: chars(arc[FILE.menu]),
    menuPal: palette(arc[FILE.menuPalette]),
    arrow: chars(arc[FILE.arrow])
  }
  if (out.talk.length !== 24 * 32 || out.sign.length !== 18 * 32 || out.menu.length !== 9 * 32) throw new Error('cadres inattendus')
  return out
}

const rgb = (pal: Uint8Array, i: number): Uint8Array => pal.subarray(i * 4, i * 4 + 3)

/** Les bords d'une bulle : ordinaire, en pics (cri), en nuage (pensée). */
export type TalkStyle = 0 | 1 | 2
export const TALK_STYLES: readonly TalkStyle[] = [0, 1, 2]

/** Boîte de dialogue 256x48 : une fenêtre de 30x4 tuiles et son bord d'une tuile ; `textPal` : couleurs du contenu. */
export function talkBox(f: FrameFiles, textPal: Uint8Array, style: TalkStyle = 0): Img {
  const out = canvas(256, 48)
  const p = { chars: f.talk, pal: f.talkPal, bank: 0 }
  fill(out, 8, 8, 240, 32, rgb(textPal, FILL))
  const put = (tile: number, col: number, row: number): void => drawTile(out, p, tile, col * 8, row * 8)
  const right = 31
  const bottom = 5
  if (style === 0) {
    put(1, 0, 0)
    put(1 | H, right, 0)
    put(1 | V, 0, bottom)
    put(1 | H | V, right, bottom)
    for (let col = 1; col < right; col++) (put(3, col, 0), put(3 | V, col, bottom))
    for (let row = 1; row < bottom; row++) (put(4, 0, row), put(4 | H, right, row))
    return out
  }
  const base = style === 1 ? { corner: 9, next: 10, under: 11, top: 6, side: 7 } : { corner: 12, next: 17, under: 18, top: 14, side: 15 }
  for (let col = 2; col < right - 1; col++) (put(base.top, col, 0), put(base.top | V, col, bottom))
  for (let row = 2; row < bottom - 1; row++) (put(base.side, 0, row), put(base.side | H, right, row))
  for (const [x, dx, hf] of [[0, 1, 0], [right, -1, H]])
    for (const [y, dy, vf] of [[0, 1, 0], [bottom, -1, V]]) {
      put(base.corner | hf | vf, x, y)
      put(base.next | hf | vf, x + dx, y)
      put(base.under | hf | vf, x, y + dy)
    }
  return out
}

/** Cadre des menus et des listes : 3x3 tuiles à étirer. */
export function menuTiles(f: FrameFiles, textPal: Uint8Array): Img {
  const out = canvas(24, 24)
  const p = { chars: f.menu, pal: f.menuPal, bank: 0 }
  fill(out, 8, 8, 8, 8, rgb(textPal, FILL))
  for (let n = 0; n < 9; n++) if (n !== 4) drawTile(out, p, n, (n % 3) * 8, Math.floor(n / 3) * 8)
  return out
}

/** Panneau 256x48 : deux colonnes de bord de chaque côté d'une fenêtre de 28x4 ; ses couleurs sont les siennes. */
export function signBox(f: FrameFiles, style: number): { img: Img; ink: string; shadow: string } {
  const out = canvas(256, 48)
  const pal = f.signPal.subarray(style * 64, style * 64 + 64)
  const p = { chars: f.sign, pal, bank: 0 }
  fill(out, 16, 8, 224, 32, rgb(pal, FILL))
  // colonne de l'écran -> colonne de la bande de six tuiles (la 4e, au milieu, est celle qu'on répète)
  const column = (col: number): number => (col < 2 ? col : col < 30 ? 2 : col - 26)
  for (let col = 0; col < 32; col++) {
    const c = column(col)
    drawTile(out, p, c, col * 8, 0)
    drawTile(out, p, 12 + c, col * 8, 40)
    if (c !== 2) for (let row = 1; row <= 4; row++) drawTile(out, p, 6 + c, col * 8, row * 8)
  }
  const css = (i: number): string => '#' + [...rgb(pal, i)].map((v) => v.toString(16).padStart(2, '0')).join('')
  return { img: out, ink: css(1), shadow: css(2) }
}

/** La flèche « suite » (une tuile 8x8) dans les couleurs du contenu. */
function arrowTile(f: FrameFiles): Uint8Array {
  return tile4(f.arrow, 0)
}

/** Les trois images 16x16 de la flèche : elle monte d'un pixel à chaque fois. */
export function waitFrames(f: FrameFiles, textPal: Uint8Array): Img[] {
  const px = arrowTile(f)
  return [0, 1, 2].map((up) => {
    const out = canvas(16, 16)
    px.forEach((v, i) => {
      if (v && v !== FILL) out.rgba.set([...rgb(textPal, v), 255], ((2 - up + (i >> 3)) * 16 + (i & 7)) * 4)
    })
    return out
  })
}

/** Curseur des listes (8x16) : la même flèche, couchée vers la droite. */
export function listCursor(f: FrameFiles, textPal: Uint8Array): Img {
  const px = arrowTile(f)
  const out = canvas(8, 16)
  px.forEach((v, i) => {
    if (v && v !== FILL) out.rgba.set([...rgb(textPal, v), 255], ((4 + (i & 7)) * 8 + (i >> 3)) * 4)
  })
  return out
}
