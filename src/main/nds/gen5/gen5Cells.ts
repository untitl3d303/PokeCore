// Poses de Blanc 2 (NCER) et leurs suites d'images (NANR) : chaque pièce d'une pose a sa banque de couleurs.
import { canvas, chars, paint, blit, cut, palette, type Img } from '../gen4/gen4UiGfx'
import { readNcer, renderCell } from '../gen4/gen4Gfx'
import type { Placed } from '../../../shared/unysMenus'

/** Banques de couleurs des pièces d'une pose (bits 12 à 15 de leur 3e attribut), dans l'ordre des pièces. */
function banks(ncer: Buffer, index: number): number[] {
  const count = ncer.readUInt16LE(24)
  const stride = ncer.readUInt16LE(26) & 1 ? 16 : 8
  const table = 24 + ncer.readUInt32LE(28)
  const n = ncer.readUInt16LE(table + index * stride)
  const first = table + count * stride + ncer.readUInt32LE(table + index * stride + 4)
  return Array.from({ length: n }, (_, i) => ncer.readUInt16LE(first + i * 6 + 4) >> 12)
}

/** Pose `index` ; x et y : son coin par rapport au point où le jeu pose le dessin. `bank` s'ajoute à celle des pièces. */
export function cell(cells: Buffer, tiles: Buffer, pal: Buffer, index = 0, bank = 0): Placed<Img> {
  const ncer = readNcer(cells)
  const oams = ncer.cells[index]?.oams
  if (!oams?.length) return { img: canvas(1, 1), x: 0, y: 0 }
  const x0 = Math.min(...oams.map((o) => o.x))
  const y0 = Math.min(...oams.map((o) => o.y))
  const w = Math.max(...oams.map((o) => o.x + o.width)) - x0
  const h = Math.max(...oams.map((o) => o.y + o.height)) - y0
  const big = 2 * Math.max(Math.abs(x0), Math.abs(y0), Math.abs(x0 + w), Math.abs(y0 + h), 8)
  const colors = palette(pal)
  const data = chars(tiles)
  const own = banks(cells, index)
  const out = canvas(big, big)
  // la première pièce est au-dessus
  for (let k = oams.length - 1; k >= 0; k--) {
    const one = { cells: [{ ...ncer.cells[index], oams: [oams[k]] }], boundary: ncer.boundary }
    blit(out, paint(renderCell(one, 0, data, big, big), big, colors, bank + (own[k] ?? 0)), 0, 0)
  }
  return { img: cut(out, big / 2 + x0, big / 2 + y0, w, h), x: x0, y: y0 }
}

/** Numéro de la pose de la première image de la suite `sequence`. */
export function firstCell(nanr: Buffer, sequence: number): number {
  if (nanr.toString('latin1', 16, 20) !== 'KNBA') throw new Error("suite d'images DS invalide")
  const base = 24
  const sequences = base + nanr.readUInt32LE(base + 4)
  const frames = base + nanr.readUInt32LE(base + 8)
  const data = base + nanr.readUInt32LE(base + 12)
  const frame = frames + nanr.readUInt32LE(sequences + sequence * 16 + 12)
  return nanr.readUInt16LE(data + nanr.readUInt32LE(frame))
}

/** Les images d'une suite, dans l'ordre : numéro de pose et durée (en images à 60 par seconde). */
export function animFrames(nanr: Buffer, sequence: number): { cell: number; duration: number }[] {
  if (nanr.toString('latin1', 16, 20) !== 'KNBA') throw new Error("suite d'images DS invalide")
  const base = 24
  const sequences = base + nanr.readUInt32LE(base + 4)
  const frames = base + nanr.readUInt32LE(base + 8)
  const data = base + nanr.readUInt32LE(base + 12)
  const at = sequences + sequence * 16
  const first = frames + nanr.readUInt32LE(at + 12)
  return Array.from({ length: nanr.readUInt16LE(at) }, (_, i) => ({ cell: nanr.readUInt16LE(data + nanr.readUInt32LE(first + i * 8)), duration: nanr.readUInt16LE(first + i * 8 + 4) }))
}
