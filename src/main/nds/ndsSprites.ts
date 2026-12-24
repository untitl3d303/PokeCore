// Images de combat des monstres DS (archive a/0/0/4) : 20 fichiers par numéro national.
// Cases utilisées : 0 face (image fixe 96x96), 1 face femelle, 2 face (feuille de pièces), 3 idem femelle,
// 9 dos fixe, 10 dos femelle, 11 dos (pièces), 12 idem femelle, 18 palette normale, 19 palette chromatique.
// Une case vide = pas de version femelle : on retombe sur la version mâle.
import { unpacked, type NdsRom } from './ndsRom'

export interface NdsImage {
  width: number
  height: number
  rgba: Uint8Array
}

export interface NdsSpriteOptions {
  back?: boolean
  shiny?: boolean
  female?: boolean
  group?: number // groupe d'images d'une forme (dsForms) ; absent = celui de l'espèce
}

const GROUP = 20
// Image fixe 96x96 : les tuiles sont rangées bloc par bloc (x, y, largeur, hauteur en pixels).
const BLOCKS_96: [number, number, number, number][] = [
  [0, 0, 64, 64],
  [64, 0, 32, 64],
  [0, 64, 64, 32],
  [64, 64, 32, 32]
]

// Contenu d'un fichier NCGR (RGCN) : { tuiles 4 bits, dimensions de l'en-tête }.
function charData(blob: Buffer): { chars: Buffer; tw: number; th: number } {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RGCN' || raw.toString('latin1', 16, 20) !== 'RAHC') throw new Error('image DS invalide')
  const th = raw.readUInt16LE(24)
  const tw = raw.readUInt16LE(26)
  const size = raw.readUInt32LE(40)
  return { chars: raw.subarray(48, 48 + size), tw, th }
}

// Palette NCLR (TTLP) : couleurs 15 bits -> RGBA, index 0 transparent.
export function readPalette(blob: Buffer): Uint8Array {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RLCN') throw new Error('palette DS invalide')
  const size = Math.min(raw.readUInt32LE(32), raw.length - 40)
  const out = new Uint8Array((size >> 1) * 4)
  for (let i = 0; i < size >> 1; i++) {
    const v = raw.readUInt16LE(40 + i * 2)
    out[i * 4] = (((v >> 0) & 31) * 255 + 15) / 31
    out[i * 4 + 1] = (((v >> 5) & 31) * 255 + 15) / 31
    out[i * 4 + 2] = (((v >> 10) & 31) * 255 + 15) / 31
    out[i * 4 + 3] = i % 16 === 0 ? 0 : 255
  }
  return out
}

// Pixels indexés (une valeur 0..15 par octet) d'une image 4 bits rangée par tuiles de 8x8.
export function tilesToIndexed(chars: Buffer, width: number, height: number): Uint8Array {
  const px = new Uint8Array(width * height)
  let c = 0
  for (let ty = 0; ty < height; ty += 8)
    for (let tx = 0; tx < width; tx += 8)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x += 2) {
          const v = chars[c++]
          const o = (ty + y) * width + tx + x
          px[o] = v & 15
          px[o + 1] = v >> 4
        }
  return px
}

function indexedToRgba(px: Uint8Array, pal: Uint8Array, bank = 0): Uint8Array {
  const out = new Uint8Array(px.length * 4)
  for (let i = 0; i < px.length; i++) {
    const p = (bank * 16 + px[i]) * 4
    out[i * 4] = pal[p]
    out[i * 4 + 1] = pal[p + 1]
    out[i * 4 + 2] = pal[p + 2]
    out[i * 4 + 3] = pal[p + 3]
  }
  return out
}

// Tuiles rangées bloc par bloc (OBJ) -> tuiles en lignes d'une image 96x96.
function reorder96(chars: Buffer): Buffer {
  const out = Buffer.alloc(chars.length)
  let src = 0
  for (const [bx, by, bw, bh] of BLOCKS_96)
    for (let y = by; y < by + bh; y += 8)
      for (let x = bx; x < bx + bw; x += 8) {
        chars.copy(out, ((y >> 3) * 12 + (x >> 3)) * 32, src, src + 32)
        src += 32
      }
  return out
}

function files(rom: NdsRom, num: number, group = num): { arc: Buffer[]; base: number } {
  if (!Number.isInteger(num) || num < 1 || num > 649) throw new RangeError(`numéro de monstre hors plage : ${num}`)
  return { arc: rom.narc('a/0/0/4'), base: group * GROUP }
}

// Case de l'image selon face/dos, parties ou fixe, femelle ; retombe sur le mâle si la case est vide.
function pick(arc: Buffer[], base: number, slot: number, female: boolean): Buffer {
  if (female && arc[base + slot + 1]?.length) return arc[base + slot + 1]
  return arc[base + slot]
}

function palette(arc: Buffer[], base: number, shiny: boolean): Uint8Array {
  return readPalette(arc[base + (shiny ? 19 : 18)])
}

// Image fixe 96x96, index 0 transparent.
export function readMonImage(rom: NdsRom, num: number, o: NdsSpriteOptions = {}): NdsImage {
  const { arc, base } = files(rom, num, o.group)
  const { chars } = charData(pick(arc, base, o.back ? 9 : 0, !!o.female))
  if (chars.length !== 0x1200) throw new Error(`image fixe inattendue (${chars.length} octets)`)
  const px = tilesToIndexed(reorder96(chars), 96, 96)
  return { width: 96, height: 96, rgba: indexedToRgba(px, palette(arc, base, !!o.shiny)) }
}

// Feuille de pièces (version animée) : pixels en lignes, 256 de large.
export function readMonParts(rom: NdsRom, num: number, o: NdsSpriteOptions = {}): NdsImage {
  const { arc, base } = files(rom, num, o.group)
  const { chars, tw } = charData(pick(arc, base, o.back ? 11 : 2, !!o.female))
  const width = tw > 0 && tw < 0x100 ? tw * 8 : 256
  const height = (chars.length * 2) / width
  const px = new Uint8Array(chars.length * 2)
  for (let i = 0; i < chars.length; i++) {
    px[i * 2] = chars[i] & 15
    px[i * 2 + 1] = chars[i] >> 4
  }
  return { width, height, rgba: indexedToRgba(px, palette(arc, base, !!o.shiny)) }
}

// Vrai si l'espèce a une image femelle différente.
export function hasFemale(rom: NdsRom, num: number, back = false): boolean {
  const { arc, base } = files(rom, num)
  return (arc[base + (back ? 10 : 1)]?.length ?? 0) > 0
}
