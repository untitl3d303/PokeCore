// Bloc TEX0 d'un modèle DS : textures (dont le format compressé par blocs de 4x4) et palettes, décodées en RGBA.
import { decodeTexture } from '../dsEffect/spa'
import { g3dDict, u16, u32 } from './g3d'

export interface TexInfo {
  name: string
  offset: number // dans les données de textures (ou celles du format 4x4)
  fmt: number // 1 A3I5, 2 4 couleurs, 3 16 couleurs, 4 256 couleurs, 5 compressé 4x4, 6 A5I3, 7 couleurs directes
  w: number
  h: number
  color0Clear: boolean
}

export interface Tex0 {
  textures: TexInfo[]
  palettes: { name: string; offset: number }[]
  decode(tex: number, pal: number): Uint8Array | null
}

const c5 = (v: number): number => (v << 3) | (v >> 2)

/** Format compressé : 2 bits par pixel dans des blocs de 4x4, chaque bloc a sa demi-palette et son mode. */
export function decode4x4(w: number, h: number, texels: Uint8Array, idx: Uint8Array, pal: Uint8Array): Uint8Array {
  const out = new Uint8Array(w * h * 4)
  const pc = (k: number): number => (k * 2 + 1 < pal.length ? pal[k * 2] | (pal[k * 2 + 1] << 8) : 0)
  const rgb = (c: number): [number, number, number] => [c & 31, (c >> 5) & 31, (c >> 10) & 31]
  const mix = (a: number, b: number, ka: number, kb: number): [number, number, number] => {
    const A = rgb(a)
    const B = rgb(b)
    return [0, 1, 2].map((i) => Math.floor((A[i] * ka + B[i] * kb) / (ka + kb))) as [number, number, number]
  }
  const bw = w >> 2
  for (let by = 0; by < h >> 2; by++)
    for (let bx = 0; bx < bw; bx++) {
      const blk = by * bw + bx
      const bits = (texels[blk * 4] | (texels[blk * 4 + 1] << 8) | (texels[blk * 4 + 2] << 16) | (texels[blk * 4 + 3] << 24)) >>> 0
      const p = (idx[blk * 2] ?? 0) | ((idx[blk * 2 + 1] ?? 0) << 8)
      const base = (p & 0x3fff) * 2
      const mode = p >> 14
      const c0 = pc(base)
      const c1 = pc(base + 1)
      const cols: ([number, number, number] | null)[] = [rgb(c0), rgb(c1), null, null]
      if (mode === 0) cols[2] = rgb(pc(base + 2))
      else if (mode === 1) cols[2] = mix(c0, c1, 1, 1)
      else if (mode === 2) {
        cols[2] = rgb(pc(base + 2))
        cols[3] = rgb(pc(base + 3))
      } else {
        cols[2] = mix(c0, c1, 5, 3)
        cols[3] = mix(c0, c1, 3, 5)
      }
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const c = cols[(bits >>> ((y * 4 + x) * 2)) & 3]
          const i = ((by * 4 + y) * w + bx * 4 + x) * 4
          if (!c) continue
          out[i] = c5(c[0])
          out[i + 1] = c5(c[1])
          out[i + 2] = c5(c[2])
          out[i + 3] = 255
        }
    }
  return out
}

/** Lit le bloc TEX0 placé en `o` dans le fichier `b`. */
export function parseTex0(b: Uint8Array, o: number): Tex0 {
  const texData = o + u32(b, o + 0x14)
  const cmpData = o + u32(b, o + 0x24)
  const cmpIdx = o + u32(b, o + 0x28)
  const palData = o + u32(b, o + 0x38)
  const end = o + u32(b, o + 4)
  const textures = g3dDict(b, o + u16(b, o + 0x0e)).map(({ name, at }): TexInfo => {
    const p = u32(b, at)
    return { name, offset: (p & 0xffff) << 3, fmt: (p >> 26) & 7, w: 8 << ((p >> 20) & 7), h: 8 << ((p >> 23) & 7), color0Clear: ((p >> 29) & 1) === 1 }
  })
  const palettes = g3dDict(b, o + u16(b, o + 0x34)).map(({ name, at }) => ({ name, offset: u16(b, at) << 3 }))
  return {
    textures,
    palettes,
    decode(t, p) {
      const tx = textures[t]
      if (!tx || !tx.fmt) return null
      const pal = tx.fmt === 7 ? new Uint8Array(0) : b.subarray(palData + (palettes[p]?.offset ?? 0), end)
      if (tx.fmt === 5) {
        const texels = b.subarray(cmpData + tx.offset, cmpData + tx.offset + (tx.w * tx.h) / 4)
        const idx = b.subarray(cmpIdx + tx.offset / 2, cmpIdx + tx.offset / 2 + (tx.w * tx.h) / 8)
        return decode4x4(tx.w, tx.h, texels, idx, pal)
      }
      const bpp = [0, 8, 2, 4, 8, 0, 8, 16][tx.fmt]
      return decodeTexture(tx.fmt, tx.w, tx.h, b.subarray(texData + tx.offset, texData + tx.offset + (tx.w * tx.h * bpp) / 8), pal, tx.color0Clear)
    }
  }
}
