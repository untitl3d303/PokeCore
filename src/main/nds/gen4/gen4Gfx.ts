// Images 2D de la 4e génération DS : tuiles (NCGR), palettes (NCLR), découpage en morceaux (NCER).
// Certaines images (créatures, portraits de combat) ont leurs pixels chiffrés.
import { unpacked } from '../ndsRom'
import { readPalette, tilesToIndexed, type NdsImage } from '../ndsSprites'

export type { NdsImage }

export interface Ncgr {
  /** Taille en tuiles de 8x8 ; 0 si le fichier ne la précise pas. */
  tw: number
  th: number
  /** Vrai : pixels en lignes (image entière) ; faux : rangés par tuiles de 8x8. */
  linear: boolean
  data: Buffer
}

export function readNcgr(blob: Buffer): Ncgr {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RGCN' || raw.toString('latin1', 16, 20) !== 'RAHC') throw new Error('image DS invalide')
  const size = (n: number): number => (n === 0xffff ? 0 : n)
  return {
    th: size(raw.readUInt16LE(24)),
    tw: size(raw.readUInt16LE(26)),
    linear: (raw.readUInt32LE(36) & 0xff) === 1,
    data: raw.subarray(48, 48 + raw.readUInt32LE(40))
  }
}

// Déchiffrement : la graine est le premier u16, puis on avance d'un générateur linéaire à chaque u16
// et on applique un ou exclusif avec ses 16 bits bas. Le premier u16 devient donc toujours 0.
export function decryptChars(data: Buffer, fromEnd = false): Buffer {
  const out = Buffer.alloc(data.length)
  const words = data.length >> 1
  let seed = data.readUInt16LE(fromEnd ? data.length - 2 : 0)
  for (let n = 0; n < words; n++) {
    const i = (fromEnd ? words - 1 - n : n) * 2 // HeartGold : portraits des dresseurs chiffrés depuis la fin
    out.writeUInt16LE(data.readUInt16LE(i) ^ (seed & 0xffff), i)
    seed = (Math.imul(seed, 0x41c64e6d) + 0x6073) >>> 0
  }
  return out
}

// Pixels 4 bits rangés en lignes -> un octet par pixel.
export function linearToIndexed(data: Buffer): Uint8Array {
  const px = new Uint8Array(data.length * 2)
  for (let i = 0; i < data.length; i++) {
    px[i * 2] = data[i] & 15
    px[i * 2 + 1] = data[i] >> 4
  }
  return px
}

/** Pixels indexés -> RGBA avec la banque de 16 couleurs `bank` ; l'index 0 reste transparent. */
export function colorize(px: Uint8Array, width: number, palette: Uint8Array, bank = 0): NdsImage {
  const rgba = new Uint8Array(px.length * 4)
  for (let i = 0; i < px.length; i++) {
    if (!px[i]) continue
    const p = (bank * 16 + px[i]) * 4
    rgba.set(palette.subarray(p, p + 4), i * 4)
  }
  return { width, height: px.length / width, rgba }
}

/** Rectangle découpé dans une image indexée. */
export function crop(px: Uint8Array, width: number, x: number, y: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let r = 0; r < h; r++) out.set(px.subarray((y + r) * width + x, (y + r) * width + x + w), r * w)
  return out
}

export { readPalette, tilesToIndexed }

export interface NcerOam {
  x: number
  y: number
  width: number
  height: number
  tile: number
  hflip: boolean
  vflip: boolean
}
export interface NcerCell {
  oams: NcerOam[]
  /** Morceau des pixels à charger pour cette pose (images à plusieurs poses) ; sinon null. */
  transfer: { offset: number; size: number } | null
}
export interface Ncer {
  cells: NcerCell[]
  /** Octets par numéro de tuile. */
  boundary: number
}

// Tailles des morceaux (forme x taille) de la console.
const OBJ_SIZES = [
  [[8, 8], [16, 16], [32, 32], [64, 64]],
  [[16, 8], [32, 8], [32, 16], [64, 32]],
  [[8, 16], [8, 32], [16, 32], [32, 64]]
]

export function readNcer(blob: Buffer): Ncer {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RECN' || raw.toString('latin1', 16, 20) !== 'KBEC') throw new Error('découpage DS invalide')
  const base = 24
  const count = raw.readUInt16LE(base)
  const stride = raw.readUInt16LE(base + 2) & 1 ? 16 : 8
  const cellsAt = base + raw.readUInt32LE(base + 4)
  const boundary = 32 << raw.readUInt32LE(base + 8)
  const transferAt = raw.readUInt32LE(base + 12)
  const oamAt = cellsAt + count * stride
  const cells: NcerCell[] = []
  for (let c = 0; c < count; c++) {
    const e = cellsAt + c * stride
    const n = raw.readUInt16LE(e)
    let o = oamAt + raw.readUInt32LE(e + 4)
    const oams: NcerOam[] = []
    for (let i = 0; i < n; i++, o += 6) {
      const a0 = raw.readUInt16LE(o)
      const a1 = raw.readUInt16LE(o + 2)
      const a2 = raw.readUInt16LE(o + 4)
      const size = OBJ_SIZES[a0 >> 14]?.[a1 >> 14]
      if (!size) continue
      oams.push({
        x: ((a1 & 0x1ff) ^ 0x100) - 0x100,
        y: ((a0 & 0xff) ^ 0x80) - 0x80,
        width: size[0],
        height: size[1],
        tile: a2 & 0x3ff,
        hflip: !(a0 & 0x100) && !!(a1 & 0x1000),
        vflip: !(a0 & 0x100) && !!(a1 & 0x2000)
      })
    }
    let transfer: NcerCell['transfer'] = null
    if (transferAt) {
      const head = base + transferAt
      const at = head + raw.readUInt32LE(head + 4) + c * 8
      transfer = { offset: raw.readUInt32LE(at), size: raw.readUInt32LE(at + 4) }
    }
    cells.push({ oams, transfer })
  }
  return { cells, boundary }
}

/** Assemble une pose sur une toile de width x height centrée sur l'origine du découpage. */
export function renderCell(ncer: Ncer, index: number, data: Buffer, width: number, height: number): Uint8Array {
  const cell = ncer.cells[index]
  const chars = cell.transfer ? data.subarray(cell.transfer.offset, cell.transfer.offset + cell.transfer.size) : data
  const out = new Uint8Array(width * height)
  // Le premier morceau de la liste est dessiné au-dessus : on parcourt à l'envers.
  for (let k = cell.oams.length - 1; k >= 0; k--) {
    const o = cell.oams[k]
    const part = chars.subarray(o.tile * ncer.boundary, o.tile * ncer.boundary + (o.width * o.height) / 2)
    if (part.length < (o.width * o.height) / 2) throw new Error('découpage hors de l image')
    const px = tilesToIndexed(part, o.width, o.height)
    for (let y = 0; y < o.height; y++)
      for (let x = 0; x < o.width; x++) {
        const v = px[(o.vflip ? o.height - 1 - y : y) * o.width + (o.hflip ? o.width - 1 - x : x)]
        const dx = width / 2 + o.x + x
        const dy = height / 2 + o.y + y
        if (v && dx >= 0 && dy >= 0 && dx < width && dy < height) out[dy * width + dx] = v
      }
  }
  return out
}
