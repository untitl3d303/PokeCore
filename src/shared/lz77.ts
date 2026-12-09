// Décompression LZ77 du BIOS de la GBA (type 0x10).
export function decompressLz77(data: Uint8Array, offset = 0): Uint8Array {
  if (offset < 0 || offset + 4 > data.length) {
    throw new Error('LZ77 : offset hors du fichier.')
  }
  if (data[offset] !== 0x10) {
    throw new Error('LZ77 : ce bloc ne commence pas par 0x10.')
  }
  const size = data[offset + 1] | (data[offset + 2] << 8) | (data[offset + 3] << 16)
  const out = new Uint8Array(size)
  let src = offset + 4
  let dst = 0

  while (dst < size) {
    if (src >= data.length) throw new Error('LZ77 : données tronquées.')
    const flags = data[src++]
    for (let bit = 7; bit >= 0 && dst < size; bit--) {
      if ((flags >> bit) & 1) {
        if (src + 1 >= data.length) throw new Error('LZ77 : données tronquées.')
        const b1 = data[src++]
        const b2 = data[src++]
        const length = (b1 >> 4) + 3
        const disp = (((b1 & 0x0f) << 8) | b2) + 1
        let from = dst - disp
        if (from < 0) throw new Error('LZ77 : référence invalide.')
        for (let i = 0; i < length && dst < size; i++) out[dst++] = out[from++]
      } else {
        if (src >= data.length) throw new Error('LZ77 : données tronquées.')
        out[dst++] = data[src++]
      }
    }
  }
  return out
}
