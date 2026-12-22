// Modules de code d'une ROM DS (« overlays ») : table de l'en-tête, décompression par la fin.
import type { NdsRom } from './ndsRom'

/** Compression « à l'envers » du code DS : les 8 derniers octets décrivent la zone à dépaqueter. */
export function unpackBackwards(src: Buffer): Buffer {
  const n = src.length
  const grow = n >= 8 ? src.readUInt32LE(n - 4) : 0
  if (!grow) return src
  const out = Buffer.alloc(n + grow)
  src.copy(out)
  const stop = n - (src.readUInt32LE(n - 8) & 0xffffff)
  let s = n - src[n - 5]
  let d = n + grow
  while (s > stop) {
    let flags = out[--s]
    for (let i = 0; i < 8 && s > stop; i++, flags <<= 1) {
      if (!(flags & 0x80)) {
        out[--d] = out[--s]
        continue
      }
      const v = (out[--s] << 8) | out[--s]
      const back = (v & 0xfff) + 3
      for (let len = (v >> 12) + 3; len > 0 && d > 0; len--) {
        d--
        out[d] = out[d + back]
      }
    }
  }
  return out
}

const header = (rom: NdsRom): Buffer => rom.read(0, 0x60)

export const overlayCount = (rom: NdsRom): number => header(rom).readUInt32LE(0x54) >> 5

/** Adresse à laquelle le jeu charge le module. */
export function overlayAddress(rom: NdsRom, id: number): number {
  return rom.read(header(rom).readUInt32LE(0x50) + id * 32, 32).readUInt32LE(4)
}

export function readOverlay(rom: NdsRom, id: number): Buffer {
  const h = header(rom)
  const e = rom.read(h.readUInt32LE(0x50) + id * 32, 32)
  const at = rom.read(h.readUInt32LE(0x48) + e.readUInt32LE(24) * 8, 8)
  const start = at.readUInt32LE(0)
  const b = rom.read(start, at.readUInt32LE(4) - start)
  const info = e.readUInt32LE(28)
  return (info >>> 24) & 1 ? unpackBackwards(b.subarray(0, info & 0xffffff)) : b
}
