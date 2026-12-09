import { decompressLz77 } from '@shared/lz77'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Boîte de texte du combat (fond 0 de l'écran de combat).
// Le code qui la charge lit trois données compressées voisines dans sa réserve de constantes :
// les tuiles (0x2000 octets), la carte de tuiles (0x1000 octets, 32x64 tuiles) et deux palettes (0x40 octets).
// La carte contient trois dispositions de 240x48, l'une sous l'autre (lignes de tuiles 14, 34 et 54) :
// 0 = message (bleu sur toute la largeur), 1 = « Que doit faire ? » + menu blanc, 2 = attaques + PP/type.
export const TEXTBOX_W = 240
export const TEXTBOX_H = 48
const LAYOUT_ROWS = [14, 34, 54]

export interface TextboxFiles {
  png: Buffer // 240x144 : les trois dispositions
  palette: string[] // 32 couleurs (#rrggbb) : textes du combat
}

function findTriple(r: Reader): number {
  for (let p = 0; p + 12 <= r.rom.length; p += 4) {
    if (lzSize(r, r.u32(p)) !== 0x2000) continue
    if (lzSize(r, r.u32(p + 4)) !== 0x1000) continue
    if (lzSize(r, r.u32(p + 8)) !== 0x40) continue
    return p
  }
  return -1
}

function hex(c: number): string {
  const v = (n: number): string => Math.round((n * 255) / 31).toString(16).padStart(2, '0')
  return '#' + v(c & 31) + v((c >> 5) & 31) + v((c >> 10) & 31)
}

export function extractBattleTextbox(r: Reader): TextboxFiles | null {
  const p = findTriple(r)
  if (p < 0) return null
  const tiles = decompressLz77(r.rom, r.off(r.u32(p)))
  const map = decompressLz77(r.rom, r.off(r.u32(p + 4)))
  const palBytes = decompressLz77(r.rom, r.off(r.u32(p + 8)))
  const pal: number[] = []
  for (let i = 0; i < 32; i++) pal.push((palBytes[i * 2] | (palBytes[i * 2 + 1] << 8)) & 0x7fff)
  const h = TEXTBOX_H * LAYOUT_ROWS.length
  const rgba = Buffer.alloc(TEXTBOX_W * h * 4)
  LAYOUT_ROWS.forEach((row, k) => {
    for (let ty = 0; ty < TEXTBOX_H / 8; ty++) {
      for (let tx = 0; tx < TEXTBOX_W / 8; tx++) {
        const i = ((row + ty) * 32 + tx) * 2
        const e = map[i] | (map[i + 1] << 8)
        const id = e & 0x3ff
        const bank = e >> 12
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const sx = e & 0x400 ? 7 - x : x
            const sy = e & 0x800 ? 7 - y : y
            const b = tiles[id * 32 + sy * 4 + (sx >> 1)] ?? 0
            const c = pal[(bank & 1) * 16 + (sx & 1 ? b >> 4 : b & 15)] ?? 0
            const o = ((k * TEXTBOX_H + ty * 8 + y) * TEXTBOX_W + tx * 8 + x) * 4
            rgba[o] = Math.round(((c & 31) * 255) / 31)
            rgba[o + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
            rgba[o + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
            rgba[o + 3] = 255
          }
        }
      }
    }
  })
  return { png: encodePngRgba(TEXTBOX_W, h, rgba), palette: pal.map(hex) }
}
