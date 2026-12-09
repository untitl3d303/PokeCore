import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import type { BattleUiFile } from './gbaBattleUi'

const BALL_SHEET_SIZE = 0x180 // 3 images de 16x16 (balle fermée, ouverte, couvercle)
const PARTICLE_SHEET_SIZE = 0x100 // 8 tuiles : traits, étoile, cercle, cœur, étincelles
const BALL_COUNT = 12

// Cherche une suite d'entrées (pointeur LZ77, taille, étiquette) de même taille dont les étiquettes se suivent.
function findSheetRun(r: Reader, size: number, count: number): number {
  const ok = (p: number): boolean => r.u16(p + 4) === size && lzSize(r, r.u32(p)) === size
  for (let p = 0; p + count * 8 <= r.rom.length; p += 4) {
    if (!ok(p)) continue
    let n = 1
    while (n < count && ok(p + n * 8) && r.u16(p + n * 8 + 6) === r.u16(p + 6) + n) n++
    if (n === count) return p
  }
  return -1
}

// Palette compressée de 32 octets repérée par son étiquette.
function findPalette(r: Reader, tag: number): number[] | null {
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    if (r.u16(p + 4) !== tag || r.u16(p + 6) !== 0 || lzSize(r, r.u32(p)) !== 0x20) continue
    const raw = decompressLz77(r.rom, r.off(r.u32(p)))
    const pal: number[] = []
    for (let i = 0; i < 16; i++) pal.push(raw[i * 2] | (raw[i * 2 + 1] << 8))
    return pal
  }
  return null
}

function putTile(rgba: Buffer, width: number, tiles: Uint8Array, index: number, pal: number[], dx: number, dy: number): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const byte = tiles[index * 32 + y * 4 + (x >> 1)] ?? 0
      const ci = x & 1 ? byte >> 4 : byte & 15
      if (ci === 0) continue
      const c = pal[ci] & 0x7fff
      const i = ((dy + y) * width + dx + x) * 4
      rgba[i] = Math.round(((c & 31) * 255) / 31)
      rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
      rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
      rgba[i + 3] = 255
    }
  }
}

// ui-balls.png : 3 images de 16x16 par ligne, une ligne par balle (ordre du jeu : Ball, Super, Safari,
// Hyper, Master, Filet, Scuba, Nid, Bis, Chrono, Luxe, Honor). ui-particles.png : 32x16 (4x2 tuiles de 8x8).
export function extractBalls(r: Reader): BattleUiFile[] | null {
  const balls = findSheetRun(r, BALL_SHEET_SIZE, BALL_COUNT)
  const particles = findSheetRun(r, PARTICLE_SHEET_SIZE, BALL_COUNT)
  if (balls < 0 || particles < 0) return null
  const W = 48
  const rgba = Buffer.alloc(W * 16 * BALL_COUNT * 4)
  for (let b = 0; b < BALL_COUNT; b++) {
    const entry = balls + b * 8
    const pal = findPalette(r, r.u16(entry + 6))
    if (!pal) return null
    const tiles = decompressLz77(r.rom, r.off(r.u32(entry)))
    for (let f = 0; f < 3; f++) {
      for (let t = 0; t < 4; t++) putTile(rgba, W, tiles, f * 4 + t, pal, f * 16 + (t & 1) * 8, b * 16 + (t >> 1) * 8)
    }
  }
  const pPal = findPalette(r, r.u16(particles + 6))
  if (!pPal) return null
  const pTiles = decompressLz77(r.rom, r.off(r.u32(particles)))
  const pRgba = Buffer.alloc(32 * 16 * 4)
  for (let t = 0; t < 8; t++) putTile(pRgba, 32, pTiles, t, pPal, (t % 4) * 8, Math.floor(t / 4) * 8)
  return [
    { name: 'ui-balls.png', data: encodePngRgba(W, 16 * BALL_COUNT, rgba) },
    { name: 'ui-particles.png', data: encodePngRgba(32, 16, pRgba) }
  ]
}
