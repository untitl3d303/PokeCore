// Bandeau « montrer le monstre » des CS à Sinnoh : le motif qui défile derrière la créature, lu dans la ROM DS. On garde la
// hauteur de la fenêtre ouverte par le jeu (80 lignes au centre de l'écran), le format du bandeau de l'écran.
import { unpacked, type NdsRom } from '../ndsRom'
import { archive, canvas, chars, drawScreen, fill, palette, readScreen, type Img } from './gen4UiGfx'

const CHARS = 0
const SCREEN = 1
const PALETTE = 2
export const BAND_W = 256
export const BAND_H = 80
const TOP = 56 // 96 (milieu de l'écran) - 40

export function readGen4Band(rom: NdsRom): Img {
  const path = [...rom.files.keys()].find((k) => k.endsWith('field_cutin.narc'))
  const arc = archive(rom, ['field_cutin.narc'], path ? rom.narc(path).length : 0, { [CHARS]: 'RGCN', [SCREEN]: 'RCSN', [PALETTE]: 'RLCN' }).map((b) => unpacked(b))
  const pal = palette(arc[PALETTE])
  const full = drawScreen(canvas(256, 192), readScreen(arc[SCREEN]), { chars: chars(arc[CHARS]), pal, bank: 0 })
  const band = canvas(BAND_W, BAND_H)
  fill(band, 0, 0, BAND_W, BAND_H, [pal[0], pal[1], pal[2], 255]) // couleur 0 : fond du bandeau
  for (let y = 0; y < BAND_H; y++)
    for (let x = 0; x < BAND_W; x++) {
      const s = ((TOP + y) * 256 + x) * 4
      if (full.rgba[s + 3]) band.rgba.set(full.rgba.subarray(s, s + 4), (y * BAND_W + x) * 4)
    }
  return band
}
