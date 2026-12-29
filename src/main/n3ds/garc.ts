// Archive GARC : des entrées numérotées, chacune d'un ou plusieurs sous-fichiers (bits d'un masque).
import { lzDecompress } from '../nds/lz'
import type { Rom3ds } from './rom'

export interface GarcSub {
  bit: number
  offset: number
  size: number
}

export interface Garc {
  path: string
  count: number
  subs(i: number): GarcSub[]
  /** contenu d'un sous-fichier, tel quel */
  raw(i: number, sub?: number): Buffer
  /** contenu décompressé (LZ11) si le sous-fichier l'est */
  get(i: number, sub?: number): Buffer
}

/** LZ11 reconnu par son octet de tête ; si la décompression échoue, les données sont rendues telles quelles. */
export function unpack(b: Buffer): Buffer {
  if (b.length < 8 || b[0] !== 0x11) return b
  const size = b.readUIntLE(1, 3) || b.readUInt32LE(4)
  if (size > 0x2000000 || size * 2 < b.length - 8) return b
  try {
    return lzDecompress(b)
  } catch {
    return b
  }
}

export function openGarc(rom: Rom3ds, path: string): Garc {
  const f = rom.file(path)
  const head = rom.read(f.offset, 0x1c)
  if (head.toString('latin1', 0, 4) !== 'CRAG') throw new Error(`${path} : pas une archive GARC`)
  const headSize = head.readUInt32LE(4)
  const dataStart = head.readUInt32LE(0x10)
  const t = rom.read(f.offset, dataStart)
  const count = t.readUInt16LE(headSize + 8)
  const fatb = headSize + t.readUInt32LE(headSize + 4)
  const list: GarcSub[][] = []
  for (let i = 0; i < count; i++) {
    let q = fatb + 12 + t.readUInt32LE(headSize + 12 + i * 4)
    const mask = t.readUInt32LE(q)
    q += 4
    const subs: GarcSub[] = []
    for (let bit = 0; bit < 32; bit++) {
      if (!((mask >>> bit) & 1)) continue
      subs.push({ bit, offset: f.offset + dataStart + t.readUInt32LE(q), size: t.readUInt32LE(q + 8) })
      q += 12
    }
    list.push(subs)
  }
  const sub = (i: number, k: number): GarcSub => {
    const s = list[i]?.[k]
    if (!s) throw new Error(`${path} : entrée ${i}/${k} absente`)
    return s
  }
  const raw = (i: number, k = 0): Buffer => rom.read(sub(i, k).offset, sub(i, k).size)
  return { path, count, subs: (i) => list[i] ?? [], raw, get: (i, k = 0) => unpack(raw(i, k)) }
}
