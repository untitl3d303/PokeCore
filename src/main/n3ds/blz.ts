// Décompression « BLZ » (LZ à l'envers) du programme ExeFS des cartouches 3DS.
export function blz(src: Buffer): Buffer {
  const n = src.length
  const info = src.readUInt32LE(n - 8)
  const extra = src.readUInt32LE(n - 4)
  if (!extra) return src
  const out = Buffer.alloc(n + extra)
  src.copy(out)
  let r = n - (info >>> 24)
  let w = out.length
  const stop = n - (info & 0xffffff)
  while (r > stop) {
    const flags = out[--r]
    for (let bit = 0x80; bit && r > stop; bit >>= 1) {
      if (!(flags & bit)) {
        out[--w] = out[--r]
        continue
      }
      r -= 2
      const v = out.readUInt16LE(r)
      const disp = (v & 0xfff) + 3
      for (let len = (v >> 12) + 3; len > 0 && w > stop; len--) {
        w--
        out[w] = out[w + disp]
      }
    }
  }
  return out
}
