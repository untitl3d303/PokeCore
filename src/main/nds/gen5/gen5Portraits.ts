// Les visages du grand écran du stade : a/2/9/1, deux fichiers par classe de dresseur (tuiles en 16 couleurs, puis
// leurs couleurs). Le visage est le carré de quatre tuiles au bout des quatre premières rangées (32 de large).
import type { NdsRom } from '../ndsRom'
import { canvas, chars, palette, type Img } from '../gen4/gen4UiGfx'

const PATH = 'a/2/9/1'
const SIDE = 4 // en tuiles
const SHEET = 32
const FIRST = 28

export function readGen5Portrait(rom: NdsRom, cls: number): Img | null {
  const arc = rom.narc(PATH)
  const [tiles, colors] = [arc?.[cls * 2], arc?.[cls * 2 + 1]]
  if (!tiles?.length || !colors?.length) return null
  const data = chars(tiles)
  const pal = palette(colors)
  if (data.length < SIDE * SHEET * 32) return null
  const out = canvas(SIDE * 8, SIDE * 8)
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const at = ((y >> 3) * SHEET + FIRST + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1)
      const v = (data[at] >> (x & 1 ? 4 : 0)) & 15
      if (v) out.rgba.set([pal[v * 4], pal[v * 4 + 1], pal[v * 4 + 2], 255], (y * out.width + x) * 4)
    }
  return out
}
