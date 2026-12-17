// Fonds plein écran des animations de combat DS (a/0/9/4 : n = carte NSCR, n+1 = tuiles NCGR, n+2 = palette NCLR),
// chargés par le jeu sur la couche BG 3 avec les palettes 8 et suivantes ; palettes des animations de palette
// (a/2/3/1 : n = rangées et durées, n+1 = NCLR).
import type { DsEffectBg } from '@shared/dsEffect/bundle'
import { unpacked, type NdsRom } from './ndsRom'

const BG = 'a/0/9/4'
const PAL_ANIM = 'a/2/3/1'
const FIRST_PAL = 8 // palette de la couche où le jeu pose la 1re couleur du fichier

/** Couleurs RGB555 d'un fichier NCLR. */
export function nclrColors(blob: Buffer): Uint16Array {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RLCN') throw new Error('palette DS invalide')
  const n = Math.min(raw.readUInt32LE(32), raw.length - 40) >> 1
  const out = new Uint16Array(n)
  for (let i = 0; i < n; i++) out[i] = raw.readUInt16LE(40 + i * 2) & 0x7fff
  return out
}

/** Fond n : pixels = indice de couleur dans la palette du fichier (0xff transparent). */
export function dsEffectBg(rom: NdsRom, n: number): DsEffectBg | null {
  const arc = rom.narc(BG)
  if (!arc[n] || !arc[n + 1] || !arc[n + 2]) return null
  const scr = unpacked(arc[n])
  const chr = unpacked(arc[n + 1])
  if (scr.toString('latin1', 0, 4) !== 'RCSN' || chr.toString('latin1', 0, 4) !== 'RGCN') return null
  const w = scr.readUInt16LE(0x18)
  const h = scr.readUInt16LE(0x1a)
  const bpp8 = chr.readUInt32LE(28) === 4
  const tiles = chr.subarray(48, 48 + chr.readUInt32LE(40))
  const tileBytes = bpp8 ? 64 : 32
  const px = new Uint8Array(w * h).fill(0xff)
  const tw = w >> 3
  for (let e = 0; e < (w >> 3) * (h >> 3) && 0x24 + e * 2 + 1 < scr.length; e++) {
    const v = scr.readUInt16LE(0x24 + e * 2)
    // cartes de plus de 256 pixels : rangées par blocs de 32x32 tuiles, comme la mémoire de la console
    const block = e >> 10
    const blocksX = Math.max(1, tw >> 5)
    const tx = ((block % blocksX) << 5) + (e & 31)
    const ty = (Math.floor(block / blocksX) << 5) + ((e >> 5) & 31)
    const tile = v & 0x3ff
    const pal = v >> 12
    if (!bpp8 && pal < FIRST_PAL) continue
    const base = tile * tileBytes
    if (base + tileBytes > tiles.length) continue
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const sx = v & 0x400 ? 7 - x : x
        const sy = v & 0x800 ? 7 - y : y
        const c = bpp8 ? tiles[base + sy * 8 + sx] : (tiles[base + sy * 4 + (sx >> 1)] >> ((sx & 1) * 4)) & 15
        if (c === 0) continue
        const i = bpp8 ? c - FIRST_PAL * 16 : (pal - FIRST_PAL) * 16 + c
        if (i >= 0) px[(ty * 8 + y) * w + tx * 8 + x] = i
      }
  }
  return { w, h, px, colors: nclrColors(arc[n + 2]) }
}

/** Données d'une animation de palette (rangées, durées), décompressées. */
export const dsPalAnimData = (rom: NdsRom, n: number): Uint8Array | null => {
  const b = rom.narc(PAL_ANIM)[n]
  return b ? unpacked(b) : null
}

/** Couleurs du fichier n de a/2/3/1 (NCLR des animations de palette), ou null. */
export function dsPalAnimColors(rom: NdsRom, n: number): Uint16Array | null {
  const b = rom.narc(PAL_ANIM)[n]
  try {
    return b ? nclrColors(b) : null
  } catch {
    return null
  }
}
