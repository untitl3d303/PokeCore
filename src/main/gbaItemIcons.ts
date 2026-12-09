import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Icônes d'objets : table d'entrées de 8 octets (pointeur image LZ77, pointeur palette LZ77), une par numéro d'objet.
// Image = 24x24 en 4 bits (0x120 octets décompressés, 3x3 tuiles de 8x8), palette = 16 couleurs (0x20 octets).
// Retrouvée par sa structure : une longue suite d'entrées qui satisfont toutes ces tailles. Aucune adresse en dur.
const IMG_SIZE = 0x120
const PAL_SIZE = 0x20
const MIN_RUN = 300

export interface ItemIconFile {
  name: string // item-icon-N.png
  data: Buffer
}

export function findItemIconTable(r: Reader): { start: number; count: number } | null {
  const ok = (p: number): boolean => p + 8 <= r.rom.length && lzSize(r, r.u32(p)) === IMG_SIZE && lzSize(r, r.u32(p + 4)) === PAL_SIZE
  let best: { start: number; count: number } | null = null
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    if (!ok(p)) continue
    let n = 1
    while (ok(p + n * 8)) n++
    if (n >= MIN_RUN && (!best || n > best.count)) best = { start: p, count: n }
    p += (n - 1) * 4 // saute le reste de la suite (le pas est de 4, une entrée fait 8 octets)
  }
  return best
}

// Décode l'icône de l'objet n en RGBA 24x24 (fond transparent).
export function decodeItemIcon(r: Reader, start: number, n: number): Buffer {
  const e = start + n * 8
  const tiles = decompressLz77(r.rom, r.off(r.u32(e)))
  const rawPal = decompressLz77(r.rom, r.off(r.u32(e + 4)))
  const pal: number[] = []
  for (let i = 0; i < 16; i++) pal.push(rawPal[i * 2] | (rawPal[i * 2 + 1] << 8))
  const rgba = Buffer.alloc(24 * 24 * 4)
  for (let t = 0; t < 9; t++) {
    const dx = (t % 3) * 8
    const dy = Math.floor(t / 3) * 8
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const byte = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        const c = pal[ci] & 0x7fff
        const i = ((dy + y) * 24 + dx + x) * 4
        rgba[i] = Math.round(((c & 31) * 255) / 31)
        rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
        rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
        rgba[i + 3] = 255
      }
    }
  }
  return rgba
}

export function extractItemIcons(r: Reader): ItemIconFile[] | null {
  const table = findItemIconTable(r)
  if (!table) return null
  const files: ItemIconFile[] = []
  for (let n = 0; n < table.count; n++) {
    files.push({ name: `item-icon-${n}.png`, data: encodePngRgba(24, 24, decodeItemIcon(r, table.start, n)) })
  }
  return files
}
