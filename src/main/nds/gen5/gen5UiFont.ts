// Polices de la 5e génération (a/0/2/3) : format NFTR de la console. Blocs « FINF » (renvois), « CGLP » (dessins,
// 2 bits par pixel, à la suite, le pixel de gauche dans les bits hauts) et « CMAP » (quel dessin pour quel
// caractère). Dans cette génération, chaque dessin porte ses trois largeurs devant lui (marge, dessin, avance). Rendu dans la forme des polices DS de l'interface (cases de 16x16).
import { unpacked, type NdsRom } from '../ndsRom'
import type { DsGlyphs } from '../gen4/gen4UiFont'

const FONT_ARCHIVE = 'a/0/2/3'
export const GEN5_FONT = 0 // police des messages et des menus

export const gen5FontFile = (rom: NdsRom, index: number): Buffer => unpacked(rom.narc(FONT_ARCHIVE)[index])

/** Caractère -> numéro de dessin. */
function readMaps(b: Buffer, at: number): Map<number, number> {
  const map = new Map<number, number>()
  for (let p = at; p && p + 12 <= b.length; p = b.readUInt32LE(p + 8)) { // le dernier renvoie après la fin
    const first = b.readUInt16LE(p)
    const last = b.readUInt16LE(p + 2)
    const kind = b.readUInt16LE(p + 4)
    const data = p + 12
    if (kind === 0) for (let c = first, g = b.readUInt16LE(data); c <= last; c++, g++) map.set(c, g)
    else if (kind === 1)
      for (let c = first; c <= last; c++) {
        const g = b.readUInt16LE(data + (c - first) * 2)
        if (g !== 0xffff) map.set(c, g)
      }
    else if (kind === 2)
      for (let i = 0, n = b.readUInt16LE(data); i < n; i++) map.set(b.readUInt16LE(data + 2 + i * 4), b.readUInt16LE(data + 4 + i * 4))
    else throw new Error('police : table de caractères inconnue')
  }
  return map
}

export function readGen5Font(b: Buffer): DsGlyphs {
  if (b.toString('latin1', 0, 4) !== 'RTFN') throw new Error('police de 5e génération invalide')
  const info = b.readUInt16LE(12) // taille de l'en-tête : le bloc FINF suit
  const glyphAt = b.readUInt32LE(info + 16)
  const mapAt = b.readUInt32LE(info + 24)
  const cellW = b[glyphAt]
  const cellH = b[glyphAt + 1]
  const cellSize = b.readUInt16LE(glyphAt + 2)
  const bytes = (cellW * cellH * 2 + 7) >> 3
  if (b[glyphAt + 6] !== 2 || cellW > 16 || cellH > 16 || cellSize !== bytes + 3) throw new Error('police : dessins inattendus')
  const count = Math.floor((b.readUInt32LE(glyphAt - 4) - 16) / cellSize)
  const out: DsGlyphs = { widths: new Map(), glyphs: new Map() }
  for (const [code, g] of readMaps(b, mapAt)) {
    if (g >= count) continue
    const cell = glyphAt + 8 + g * cellSize
    const left = b.readInt8(cell)
    const at = cell + 3
    const px = new Array<number>(256).fill(0)
    for (let y = 0; y < cellH; y++)
      for (let x = 0; x < cellW; x++) {
        const bit = (y * cellW + x) * 2
        const v = (b[at + (bit >> 3)] >> (6 - (bit & 7))) & 3
        if (x + left >= 0 && x + left < 16) px[y * 16 + x + left] = v
      }
    const ch = String.fromCharCode(code)
    out.widths.set(ch, b[cell + 2]) // avance
    out.glyphs.set(ch, px.join(''))
  }
  return out
}
