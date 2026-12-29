// Images « FLIM » (icônes d'espèces et d'objets, portraits, carte) : pixels au début, description de 40 octets à la fin.
import { decodePixels } from './gfTexture'

export interface Flim {
  width: number
  height: number
  rgba: Uint8Array
}

/** format FLIM -> code des textures GF */
const FORMATS: Record<number, number> = { 5: 0x2, 7: 0x17, 8: 0x16, 9: 0x4, 0xa: 0x2a, 0xb: 0x2b }

export function parseFlim(b: Uint8Array): Flim {
  const foot = b.length - 40
  if (foot < 0 || String.fromCharCode(...b.subarray(foot, foot + 4)) !== 'FLIM') throw new Error('image FLIM : pied absent')
  const u16 = (at: number): number => b[at] | (b[at + 1] << 8)
  const width = u16(foot + 0x1c)
  const height = u16(foot + 0x1e)
  const format = FORMATS[b[foot + 0x22]]
  const orientation = b[foot + 0x23] >> 2
  if (format === undefined) throw new Error(`image FLIM : format ${b[foot + 0x22]} inconnu`)
  const pow = (v: number): number => 2 ** Math.ceil(Math.log2(Math.max(8, v)))
  const turned = orientation === 1
  // orientation 1 : l'image est rangée tournée d'un quart de tour
  const w = pow(turned ? height : width)
  const h = pow(turned ? width : height)
  const px = decodePixels(b.subarray(0, foot), w, h, format)
  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      // position dans la mémoire ; decodePixels en range les lignes à l’envers
      const col = turned ? height - 1 - y : x
      const row = turned ? x : y
      if (col >= w || row >= h) continue
      const s = ((h - 1 - row) * w + col) * 4
      rgba.set(px.subarray(s, s + 4), (y * width + x) * 4)
    }
  return { width, height, rgba }
}
