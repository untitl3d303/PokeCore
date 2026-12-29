// Texture « GF » : en-tête puis pixels au format de la puce (carreaux 8x8 en ordre Z, ou ETC1).
import { Reader, section } from './reader'
import type { Texture } from './types'

export const TEXTURE_MAGIC = 0x15041213

const Z = Array.from({ length: 64 }, (_, i) => [(i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4), ((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4)])
const ETC = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]]
const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v)
const x5 = (v: number): number => (v << 3) | (v >> 2)
const x4 = (v: number): number => v * 17

/** codes de format GF -> format de la puce */
const FORMATS: Record<number, string> = {
  0x2: 'rgb565', 0x3: 'rgb8', 0x4: 'rgba8', 0x16: 'rgba4', 0x17: 'rgb5a1', 0x23: 'la8', 0x24: 'hilo8',
  0x25: 'l8', 0x26: 'a8', 0x27: 'la4', 0x28: 'l4', 0x29: 'a4', 0x2a: 'etc1', 0x2b: 'etc1a4'
}
const BITS: Record<string, number> = { rgba8: 32, rgb8: 24, rgba4: 16, rgb5a1: 16, rgb565: 16, la8: 16, hilo8: 16, l8: 8, a8: 8, la4: 8, l4: 4, a4: 4, etc1: 4, etc1a4: 8 }

export function decodePixels(d: Uint8Array, w: number, h: number, format: number): Uint8Array {
  const kind = FORMATS[format]
  if (!kind) throw new Error(`format de texture inconnu : ${format}`)
  if ((w * h * BITS[kind]) / 8 > d.length) throw new Error(`texture tronquée : ${w}x${h} ${kind}, ${d.length} octets`)
  const out = new Uint8Array(w * h * 4)
  const put = (x: number, y: number, r: number, g: number, b: number, a: number): void => {
    if (x >= w || y >= h) return
    const k = ((h - 1 - y) * w + x) * 4
    out[k] = r
    out[k + 1] = g
    out[k + 2] = b
    out[k + 3] = a
  }
  let p = 0
  const u16 = (): number => {
    p += 2
    return d[p - 2] | (d[p - 1] << 8)
  }
  const u32 = (): number => (u16() | (u16() << 16)) >>> 0
  if (kind === 'etc1' || kind === 'etc1a4') {
    for (let ty = 0; ty < h; ty += 8)
      for (let tx = 0; tx < w; tx += 8)
        for (const [bx, by] of [[0, 0], [4, 0], [0, 4], [4, 4]]) {
          const alpha = kind === 'etc1a4' ? [u32(), u32()] : null
          const lo = u32()
          const hi = u32()
          const flip = hi & 1
          const diff = (hi >> 1) & 1
          const c1: number[] = []
          const c2: number[] = []
          for (const v of [hi >>> 24, (hi >>> 16) & 255, (hi >>> 8) & 255]) {
            if (diff) {
              const a = v >> 3
              c1.push(x5(a))
              c2.push(x5((a + (((v & 7) << 29) >> 29)) & 31))
            } else {
              c1.push(x4(v >> 4))
              c2.push(x4(v & 15))
            }
          }
          const t1 = ETC[(hi >> 5) & 7]
          const t2 = ETC[(hi >> 2) & 7]
          for (let x = 0; x < 4; x++)
            for (let y = 0; y < 4; y++) {
              const i = x * 4 + y
              const second = flip ? y > 1 : x > 1
              const c = second ? c2 : c1
              const m = (second ? t2 : t1)[(lo >>> i) & 1] * ((lo >>> (i + 16)) & 1 ? -1 : 1)
              const a = alpha ? x4((alpha[i >> 3] >>> ((i & 7) * 4)) & 15) : 255
              put(tx + bx + x, ty + by + y, clamp(c[0] + m), clamp(c[1] + m), clamp(c[2] + m), a)
            }
        }
    return out
  }
  for (let ty = 0; ty < h; ty += 8)
    for (let tx = 0; tx < w; tx += 8)
      for (let i = 0; i < 64; i++) {
        const x = tx + Z[i][0]
        const y = ty + Z[i][1]
        let v: number
        switch (kind) {
          case 'rgba8': put(x, y, d[p + 3], d[p + 2], d[p + 1], d[p]); p += 4; break
          case 'rgb8': put(x, y, d[p + 2], d[p + 1], d[p], 255); p += 3; break
          case 'rgb5a1': v = u16(); put(x, y, x5(v >> 11), x5((v >> 6) & 31), x5((v >> 1) & 31), v & 1 ? 255 : 0); break
          case 'rgb565': v = u16(); put(x, y, x5(v >> 11), (((v >> 5) & 63) * 255) / 63, x5(v & 31), 255); break
          case 'rgba4': v = u16(); put(x, y, x4(v >> 12), x4((v >> 8) & 15), x4((v >> 4) & 15), x4(v & 15)); break
          case 'la8': put(x, y, d[p + 1], d[p + 1], d[p + 1], d[p]); p += 2; break
          case 'hilo8': put(x, y, d[p + 1], d[p], 255, 255); p += 2; break
          case 'l8': put(x, y, d[p], d[p], d[p], 255); p++; break
          case 'a8': put(x, y, 255, 255, 255, d[p]); p++; break
          case 'la4': put(x, y, x4(d[p] >> 4), x4(d[p] >> 4), x4(d[p] >> 4), x4(d[p] & 15)); p++; break
          default:
            v = x4(i & 1 ? d[p++] >> 4 : d[p] & 15)
            if (kind === 'l4') put(x, y, v, v, v, 255)
            else put(x, y, 255, 255, 255, v)
        }
      }
  return out
}

export function parseTexture(bytes: Uint8Array): Texture {
  const r = new Reader(bytes)
  if (r.u32() !== TEXTURE_MAGIC) throw new Error('texture GF : magique absente')
  r.skip(4) // nombre de sections
  section(r, 'texture')
  const length = r.u32()
  r.skip(12)
  const name = r.text(0x40)
  const width = r.u16()
  const height = r.u16()
  const format = r.u16()
  r.u16() // niveaux réduits : seul le premier est lu
  r.skip(16)
  return { name, width, height, format, rgba: decodePixels(r.take(length), width, height, format) }
}
