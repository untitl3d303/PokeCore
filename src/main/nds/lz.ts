// Décompression LZ10 / LZ11 (formats du BIOS de la DS).
export function lzDecompress(b: Buffer): Buffer {
  const type = b[0]
  if (type !== 0x10 && type !== 0x11) throw new Error('données non compressées en LZ')
  let size = b.readUIntLE(1, 3)
  let i = 4
  if (size === 0) {
    size = b.readUInt32LE(4)
    i = 8
  }
  const out = Buffer.alloc(size)
  let o = 0
  while (o < size && i < b.length) {
    const flags = b[i++]
    for (let bit = 0x80; bit && o < size && i < b.length; bit >>= 1) {
      if (!(flags & bit)) {
        out[o++] = b[i++]
        continue
      }
      let len: number
      const hi = b[i] >> 4
      if (type === 0x10) len = hi + 3
      else if (hi === 0) {
        len = ((b[i] & 15) << 4) + (b[i + 1] >> 4) + 0x11
        i += 1
      } else if (hi === 1) {
        len = ((b[i] & 15) << 12) + (b[i + 1] << 4) + (b[i + 2] >> 4) + 0x111
        i += 2
      } else len = hi + 1
      const disp = ((b[i] & 15) << 8) + b[i + 1] + 1
      i += 2
      if (disp > o) throw new Error('LZ : retour avant le début')
      for (; len > 0 && o < size; len--, o++) out[o] = out[o - disp]
    }
  }
  return out
}
