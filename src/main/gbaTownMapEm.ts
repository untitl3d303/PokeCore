import { decompressLz77 } from '@shared/lz77'
import { HOENN_LAYOUT } from '@shared/townMap'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { findRegionGrid, firstRef, isPalette, rgb, type RegionMapFiles } from './gbaTownMap'

// Carte de Hoenn (Émeraude), retrouvée par structure :
// - grille des lieux : 28x15 octets, une seule couche (Bourg-en-Vol dedans, « aucun » = 1re case) ;
// - près du code qui cite la grille : tuiles LZ77 8 bits (0x3A40 octets = 233 tuiles de 64 octets) et plan LZ77 0x1000
//   (fond « affine » 64x64 cases d'un octet = n° de tuile) ; la palette précède les tuiles dans la ROM (32 couleurs sur
//   la ROM FR : 0x40 octets) ; le jeu en charge 48 à partir d'elle, à la couleur 0x70. L'écran montre le coin haut-gauche du plan (30x20 cases).
const TILES_SIZE = 0x3a40
const MAP_SIZE = 0x1000
const PAL_AT = 0x70 // première couleur de la palette du fond
const PAL_COLORS = 48

export function extractHoennMap(r: Reader, home: number): RegionMapFiles | null {
  const L = HOENN_LAYOUT
  const grid = findRegionGrid(r, home, L.width, L.height, 1)
  if (!grid) return null
  const ref = firstRef(r, 0x08000000 + grid.off)
  if (ref < 0) return null
  let tilesAt = -1
  let mapAt = -1
  for (let o = Math.max(0, ref - 0x8000) & ~3; o + 4 <= Math.min(r.rom.length, ref + 0x4000); o += 4) {
    const v = r.u32(o)
    if (!r.isPtr(v)) continue
    const size = lzSize(r, v)
    if (size === TILES_SIZE && tilesAt < 0) tilesAt = r.off(v)
    else if (size === MAP_SIZE && mapAt < 0) mapAt = r.off(v)
  }
  if (tilesAt < 0 || mapAt < 0) return null
  const palSize = [0x60, 0x40, 0x20].find((n) => tilesAt >= n && isPalette(r, tilesAt - n, n / 2))
  if (palSize === undefined) return null
  const palAt = tilesAt - palSize
  const tiles = decompressLz77(r.rom, tilesAt)
  const map = decompressLz77(r.rom, mapAt)
  const W = 240
  const H = 160
  const rgba = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = map[(y >> 3) * 64 + (x >> 3)] ?? 0
      const v = tiles[t * 64 + (y & 7) * 8 + (x & 7)] ?? 0
      const k = v - PAL_AT
      if (k < 0 || k >= PAL_COLORS) continue
      const [cr, cg, cb] = rgb(r.u16(palAt + k * 2))
      const i = (y * W + x) * 4
      rgba[i] = cr
      rgba[i + 1] = cg
      rgba[i + 2] = cb
      rgba[i + 3] = 255
    }
  }
  const layer = L.width * L.height
  const cells = [...r.rom.subarray(grid.off, grid.off + layer)]
  return {
    pngs: [encodePngRgba(W, H, rgba)],
    icon: null,
    info: { pages: [{ grid: cells, dungeons: Array(layer).fill(grid.none) }], none: grid.none, width: L.width, height: L.height, origin: L.origin, crop: L.crop }
  }
}
