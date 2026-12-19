// Données compressées « RL » (en-tête 0x30 + taille sur 24 bits ; blocs : bit 7 = répétition de n + 3 octets, sinon n + 1 octets bruts).
import type { Reader } from './gbaMaps'

export const isRl = (r: Reader, v: number | null): v is number => v !== null && r.isPtr(v) && r.u8(r.off(v)) === 0x30 && (r.u32(r.off(v)) >>> 8) > 0

export function rlBytes(r: Reader, ptr: number): Uint8Array {
  const o = r.off(ptr)
  const size = r.u32(o) >>> 8
  const out = new Uint8Array(size)
  let p = o + 4
  let n = 0
  while (n < size) {
    const f = r.u8(p++)
    if (f & 0x80) {
      const len = (f & 0x7f) + 3
      const b = r.u8(p++)
      for (let i = 0; i < len && n < size; i++) out[n++] = b
    } else {
      const len = (f & 0x7f) + 1
      for (let i = 0; i < len && n < size; i++) out[n++] = r.u8(p++)
    }
  }
  return out
}

// Octet qui suit le flux RL (aligné sur 4) : les flux d'un même groupe se suivent dans la ROM
export function rlEnd(r: Reader, ptr: number): number {
  const o = r.off(ptr)
  const size = r.u32(o) >>> 8
  let p = o + 4
  let n = 0
  while (n < size) {
    const f = r.u8(p++)
    if (f & 0x80) {
      n += (f & 0x7f) + 3
      p++
    } else {
      const len = (f & 0x7f) + 1
      n += len
      p += len
    }
  }
  return (ptr - o + ((p + 3) & ~3)) >>> 0
}
