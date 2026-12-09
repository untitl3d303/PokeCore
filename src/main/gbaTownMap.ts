import { decompressLz77 } from '@shared/lz77'
import { REGION_GRID_H, REGION_GRID_W, type RegionMapInfo } from '@shared/townMap'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Carte de la région (écran « Carte » de la ROM) :
// - grille des lieux : 22x15 octets par couche (n° de lieu par case de 8x8 px, ou « aucun »),
//   couche 0 = villes et routes, couche 1 = grottes et bâtiments ; repérée par sa forme (Bourg Palette dedans).
// - le code qui lit cette grille a, dans ses réserves de constantes, les pointeurs vers les images :
//   tuiles LZ77 0x2800 (320 tuiles 4 bits), plan LZ77 0x4B0 (30x20, écran GBA) de Kanto = le 1er après les tuiles,
//   palette brute = pointeur juste avant les tuiles (5 palettes), icône grotte = LZ77 0x40 (2 tuiles) + sa palette.
const LAYER = REGION_GRID_W * REGION_GRID_H

export function findRegionGrid(r: Reader, pallet: number): { off: number; none: number } | null {
  const rom = r.rom
  for (let o = 0; o + LAYER * 2 <= rom.length; o += 2) {
    const none = rom[o]
    if (none <= pallet) continue
    let empty = 0
    let hasPallet = false
    let ok = true
    for (let i = 0; i < LAYER; i++) {
      const v = rom[o + i]
      if (v === none) empty++
      else if (v < pallet || v > none) {
        ok = false
        break
      } else if (v === pallet) hasPallet = true
    }
    if (ok && hasPallet && empty > 100 && empty < LAYER - 10) return { off: o, none }
  }
  return null
}

function ptrWords(r: Reader, lo: number, hi: number): { at: number; to: number }[] {
  const out: { at: number; to: number }[] = []
  for (let o = Math.max(0, lo & ~3); o + 4 <= Math.min(hi, r.rom.length); o += 4) {
    const v = r.u32(o)
    if (r.isPtr(v)) out.push({ at: o, to: r.off(v) })
  }
  return out
}

function isPalette(r: Reader, o: number, n: number): boolean {
  for (let i = 0; i < n; i++) if (r.u16(o + i * 2) & 0x8000) return false
  return true
}

function rgb(c: number): [number, number, number] {
  return [Math.round(((c & 31) * 255) / 31), Math.round((((c >> 5) & 31) * 255) / 31), Math.round((((c >> 10) & 31) * 255) / 31)]
}

export interface RegionMapFiles {
  png: Buffer // 240x160, l'écran de la carte de Kanto
  icon: Buffer | null // carré bleu des grottes (8x8)
  info: RegionMapInfo
}

export function extractRegionMap(r: Reader, pallet: number): RegionMapFiles | null {
  const grid = findRegionGrid(r, pallet)
  if (!grid) return null
  const gridPtr = 0x08000000 + grid.off
  let ref = -1
  for (let o = 0; o + 4 <= r.rom.length; o += 4) if (r.u32(o) === gridPtr) ((ref = o), (o = r.rom.length))
  if (ref < 0) return null
  const words = ptrWords(r, ref - 0x6000, ref + 0x2000)
  const tilesIdx = words.findIndex((w) => lzSize(r, 0x08000000 + w.to) === 0x2800)
  if (tilesIdx < 0) return null
  const tilesW = words[tilesIdx]
  const mapW = words.find((w) => w.at > tilesW.at && w.at < tilesW.at + 0x80 && lzSize(r, 0x08000000 + w.to) === 0x4b0)
  // palette : LoadPalette(pal, 0, 0xA0) = « ldr r0,=pal ; mov r1,#0 ; mov r2,#0xA0 ; bl »
  let palW: { to: number } | null = null
  for (let o = Math.max(0, tilesW.at - 0x200) & ~1; o < tilesW.at && !palW; o += 2) {
    if ((r.u16(o) & 0xff00) !== 0x4800 || r.u16(o + 2) !== 0x2100 || r.u16(o + 4) !== 0x22a0) continue
    const v = r.u32(((o + 4) & ~3) + (r.u16(o) & 0xff) * 4)
    if (r.isPtr(v) && isPalette(r, r.off(v), 80)) palW = { to: r.off(v) }
  }
  if (!mapW || !palW) return null
  const tiles = decompressLz77(r.rom, tilesW.to)
  const map = decompressLz77(r.rom, mapW.to)
  const pal: number[] = []
  for (let i = 0; i < 80; i++) pal.push(r.u16(palW.to + i * 2))
  const W = 240
  const H = 160
  const rgba = Buffer.alloc(W * H * 4)
  for (let ty = 0; ty < 20; ty++) {
    for (let tx = 0; tx < 30; tx++) {
      const e = map[(ty * 30 + tx) * 2] | (map[(ty * 30 + tx) * 2 + 1] << 8)
      const t = e & 0x3ff
      const p = (e >> 12) & 15
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const sy = e & 0x800 ? 7 - y : y
          const b = tiles[t * 32 + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? b >> 4 : b & 15
          const [cr, cg, cb] = rgb(pal[p * 16 + ci] ?? 0)
          const i = ((ty * 8 + y) * W + tx * 8 + x) * 4
          rgba[i] = cr
          rgba[i + 1] = cg
          rgba[i + 2] = cb
          rgba[i + 3] = 255
        }
      }
    }
  }
  // icône des grottes : 2e tuile d'un petit bloc LZ77 de 0x40 octets ; palette = 1er pointeur brut qui suit
  let icon: Buffer | null = null
  const iconIdx = words.findIndex((w) => w.at > ref && lzSize(r, 0x08000000 + w.to) === 0x40)
  if (iconIdx >= 0) {
    const ipal = words.slice(iconIdx + 1).find((w) => r.u8(w.to) !== 0x10 && isPalette(r, w.to, 16) && r.u16(w.to + 2) !== 0)
    if (ipal) {
      const it = decompressLz77(r.rom, words[iconIdx].to)
      const px = Buffer.alloc(8 * 8 * 4)
      for (let i = 0; i < 64; i++) {
        const b = it[32 + (i >> 3) * 4 + ((i & 7) >> 1)]
        const ci = i & 1 ? b >> 4 : b & 15
        if (ci === 0) continue
        const [cr, cg, cb] = rgb(r.u16(ipal.to + ci * 2))
        px[i * 4] = cr
        px[i * 4 + 1] = cg
        px[i * 4 + 2] = cb
        px[i * 4 + 3] = 255
      }
      icon = encodePngRgba(8, 8, px)
    }
  }
  const cells = (layer: number): number[] => [...r.rom.subarray(grid.off + layer * LAYER, grid.off + (layer + 1) * LAYER)]
  return { png: encodePngRgba(W, H, rgba), icon, info: { grid: cells(0), dungeons: cells(1), none: grid.none } }
}
