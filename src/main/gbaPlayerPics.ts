import { decompressLz77 } from '@shared/lz77'
import { findRuns, lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Images de dos du joueur (Red et Leaf), lues dans la ROM de l'utilisateur et gardées dans son cache.
// Dans la ROM : un tableau de cadres 64x64 en 4 bits NON compressés (entrées de 8 octets : pointeur, taille 0x800,
// pointeurs espacés de 0x800) et un petit tableau de palettes compressées (pointeur LZ77 de 0x20 octets, étiquette
// 0, 1, 2...). Vérifié visuellement sur la ROM FR : cadres 0 à 4 = Red, 5 à 9 = Leaf ; palette 0 = Red, 1 = Leaf.
// Cadre 0 = debout, cadres 1 à 4 = lancer de la balle.
export const BACK_FRAMES = 5
const FRAME_BYTES = 0x800

function framesTable(r: Reader): number | null {
  let best: { start: number; len: number } | null = null
  for (let p = 0; p + 8 <= r.rom.length; p += 4) {
    let n = 0
    while (p + (n + 1) * 8 <= r.rom.length) {
      const q = p + n * 8
      if (!r.isPtr(r.u32(q)) || r.u32(q + 4) !== FRAME_BYTES) break
      if (n > 0 && r.u32(q) !== r.u32(q - 8) + FRAME_BYTES) break
      n++
    }
    if (n >= 2 * BACK_FRAMES && (!best || n > best.len)) best = { start: p, len: n }
    if (n > 0) p += (n - 1) * 8
  }
  return best ? best.start : null
}

function palettesTable(r: Reader): number | null {
  // petit tableau (4 à 8 entrées) dont la première étiquette est 0 ; les grands tableaux de dresseurs sont exclus
  const runs = findRuns(r, 8, (p) => lzSize(r, r.u32(p)) === 0x20 && r.u16(p + 6) === 0, 2).filter(
    (s) => s.len >= 4 && s.len <= 8 && r.u16(s.start + 4) === 0
  )
  return runs.length === 1 ? runs[0].start : null
}

// Une bande de 5 cadres (320x64) pour un joueur : who 0 = Red, 1 = Leaf.
function strip(r: Reader, frames: number, pals: number, who: 0 | 1): Buffer {
  const pb = decompressLz77(r.rom, r.off(r.u32(pals + who * 8)))
  const colors: number[] = []
  for (let c = 0; c < 16; c++) colors.push(pb[c * 2] | (pb[c * 2 + 1] << 8))
  const W = 64 * BACK_FRAMES
  const rgba = Buffer.alloc(W * 64 * 4)
  for (let f = 0; f < BACK_FRAMES; f++) {
    const base = r.off(r.u32(frames + (who * BACK_FRAMES + f) * 8))
    for (let t = 0; t < 64; t++)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const byte = r.rom[base + t * 32 + y * 4 + (x >> 1)] ?? 0
          const ci = x & 1 ? byte >> 4 : byte & 15
          const px = f * 64 + (t % 8) * 8 + x
          const py = Math.floor(t / 8) * 8 + y
          const o = (py * W + px) * 4
          const col = colors[ci]
          rgba[o] = Math.round(((col & 31) * 255) / 31)
          rgba[o + 1] = Math.round((((col >> 5) & 31) * 255) / 31)
          rgba[o + 2] = Math.round((((col >> 10) & 31) * 255) / 31)
          rgba[o + 3] = ci === 0 ? 0 : 255
        }
  }
  return encodePngRgba(W, 64, rgba)
}

export function extractPlayerBack(r: Reader): { name: string; data: Buffer }[] {
  const frames = framesTable(r)
  const pals = palettesTable(r)
  if (frames === null || pals === null) return []
  return [
    { name: 'player-back-0.png', data: strip(r, frames, pals, 0) },
    { name: 'player-back-1.png', data: strip(r, frames, pals, 1) }
  ]
}
