// Écran du bas du combat de Blanc 2 (a/0/1/1) : chaque image est découpée dans l'écran que le jeu compose.
import type { NdsRom } from '../ndsRom'
import { canvas, cellImage, chars, cut, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { UnysBattleArt } from '../../../shared/unysBattleArt'

const PALETTE = 0x167 // Blanche 2 (Noire 2 : le fichier suivant)
// Banque de couleurs de la plaque de chaque type (ordre des types du jeu), puis celle d'une case vide.
const TYPE_PALETTES = [464, 470, 473, 471, 472, 476, 475, 477, 479, 465, 466, 468, 467, 469, 478, 474, 480]
const EMPTY_PALETTE = 463
const FOE_PALETTE = 481
const ALLY_PALETTE = 482

/** Rectangle qui entoure les points dessinés d'une zone. */
function bounds(img: Img, x0: number, y0: number, x1: number, y1: number): Img {
  let [l, t, r, b] = [x1, y1, x0, y0]
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++)
      if (img.rgba[(y * img.width + x) * 4 + 3]) [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x + 1), Math.max(b, y + 1)]
  if (r <= l) throw new Error('écran du bas : zone vide')
  return cut(img, l, t, r - l, b - t)
}

export function gen5BattleBottom(rom: NdsRom, a: Buffer[]): Pick<UnysBattleArt<Img>, 'bottom'> {
  const base = palette(a[PALETTE])
  const tiles = chars(a[0x166])
  // fenêtre de 256x192 à (sx, sy) d'une carte de 512x512
  const layer = (id: number, sx: number, sy: number, pal = base): Img => drawScreen(canvas(256, 192), readScreen(a[id]), { chars: tiles, pal }, sx / 8, sy / 8)
  const withBank = (bank: number, file: number): Uint8Array => {
    const out = new Uint8Array(base)
    out.set(palette(a[file]).subarray(0, 64), bank * 64)
    return out
  }
  const background = canvas(256, 192)
  for (let i = 0; i < 256 * 192; i++) background.rgba.set([base[0], base[1], base[2], 255], i * 4)
  drawScreen(background, readScreen(a[0x17e]), { chars: chars(a[0x17d]), pal: base, eightBits: true })
  const command = layer(361, 0, 0)
  const ballHalves = layer(372, 0, 0)
  // plaque d'attaque : la première de l'écran des attaques, avec la banque de couleurs de sa case (9)
  const plate = (file: number): Img => bounds(layer(379, 256, 192, withBank(9, file)), 0, 33, 128, 80)
  // cibles à deux : en haut les adversaires (banques 7 et 8), en bas les alliés (9 et 10)
  const targets = (): Img => {
    const pal = withBank(7, FOE_PALETTE)
    pal.set(palette(a[ALLY_PALETTE]).subarray(0, 64), 9 * 64)
    return layer(373, 256, 192, pal)
  }
  const target = targets()
  return {
    bottom: {
      background,
      fight: cut(ballHalves, 84, 69, 88, 48),
      bag: bounds(command, 0, 130, 90, 192),
      run: bounds(command, 90, 130, 170, 192),
      team: bounds(command, 170, 130, 256, 192),
      shift: bounds(layer(362, 256, 0), 0, 130, 90, 192),
      back: bounds(layer(361, 256, 0), 160, 130, 256, 192),
      plates: TYPE_PALETTES.map(plate),
      emptyPlate: plate(EMPTY_PALETTE),
      targetFoe: bounds(target, 0, 32, 128, 85),
      targetAlly: bounds(target, 0, 87, 128, 130),
      cursor: [0, 1, 2, 3].map((i) => {
        const c = cellImage(a[0x1a9], a[0x1a8], palette(a[0x1a5]), i)
        return { width: c.width, height: c.height, rgba: c.rgba }
      })
    }
  }
}
