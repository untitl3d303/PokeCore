// Outils de dessin pour l'habillage DS : toile RGBA, cartes de tuiles (NSCR), poses (NCER) et archives.
// Une archive ou un fichier qui n'a pas la forme attendue donne une erreur : l'appelant garde alors son habillage.
import { unpacked, type NdsRom } from '../ndsRom'
import { readPalette, tilesToIndexed } from '../ndsSprites'
import { encodePngRgba } from '../../png'
import { blit, canvas, cut, type Img } from '../../../shared/dsImg'
import { readNcer, readNcgr, renderCell, type Ncer } from './gen4Gfx'

export { blit, canvas, cut, fill, type Img } from '../../../shared/dsImg'

export const pngUrl = (i: Img): string => 'data:image/png;base64,' + encodePngRgba(i.width, i.height, Buffer.from(i.rgba)).toString('base64')

/** Pixels indexés -> image ; l'index 0 est transparent. */
export function paint(px: Uint8Array, width: number, pal: Uint8Array, bank = 0): Img {
  const out = canvas(width, px.length / width)
  for (let i = 0; i < px.length; i++) if (px[i]) out.rgba.set(pal.subarray((bank * 16 + px[i]) * 4, (bank * 16 + px[i]) * 4 + 4), i * 4)
  return out
}

/** Tuile 4 bits numéro `n` (8x8, index 0..15). */
export const tile4 = (chars: Buffer, n: number): Uint8Array => tilesToIndexed(chars.subarray(n * 32, n * 32 + 32), 8, 8)

/** Une banque de 16 couleurs en texte CSS. */
export function cssColor(pal: Uint8Array, index: number): string {
  return '#' + [0, 1, 2].map((k) => pal[index * 4 + k].toString(16).padStart(2, '0')).join('')
}

export interface Screen {
  width: number // en tuiles
  height: number
  at(x: number, y: number): number
}

// Carte de tuiles : au-delà de 256 pixels de large, la console range des blocs de 32x32 les uns après les autres.
export function readScreen(blob: Buffer): Screen {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RCSN') throw new Error('carte de tuiles DS invalide')
  const width = raw.readUInt16LE(24) >> 3
  const height = raw.readUInt16LE(26) >> 3
  const size = raw.readUInt32LE(32)
  const data = raw.subarray(36, 36 + size)
  return {
    width,
    height,
    at(x, y) {
      const block = Math.floor(y / 32) * Math.max(1, width / 32) + Math.floor(x / 32)
      const o = width > 32 ? (block * 1024 + (y % 32) * 32 + (x % 32)) * 2 : (y * width + x) * 2
      return o + 2 <= data.length ? data.readUInt16LE(o) : 0
    }
  }
}

export interface TilePaint {
  chars: Buffer
  pal: Uint8Array
  eightBits?: boolean
  /** Force la banque de couleurs de toutes les tuiles. */
  bank?: number
}

/** Dessine une tuile décrite par une entrée de carte (numéro, retournements, banque) en (x, y). */
export function drawTile(dst: Img, p: TilePaint, entry: number, x: number, y: number): void {
  const n = entry & 0x3ff
  const bank = p.bank ?? entry >> 12
  const size = p.eightBits ? 64 : 32
  if ((n + 1) * size > p.chars.length) return
  const px = p.eightBits ? p.chars.subarray(n * 64, n * 64 + 64) : tile4(p.chars, n)
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const v = px[(entry & 0x800 ? 7 - r : r) * 8 + (entry & 0x400 ? 7 - c : c)]
      const dx = x + c
      const dy = y + r
      if (!v || dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue
      const i = (p.eightBits ? v : bank * 16 + v) * 4
      dst.rgba.set([p.pal[i], p.pal[i + 1], p.pal[i + 2], 255], (dy * dst.width + dx) * 4)
    }
}

/** Rectangle de tuiles (sx, sy, w, h) d'une carte, posé à la tuile (dx, dy) de l'image. */
export function drawScreen(dst: Img, s: Screen, p: TilePaint, sx = 0, sy = 0, w = 32, h = 24, dx = 0, dy = 0): Img {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) drawTile(dst, p, s.at(sx + x, sy + y), (dx + x) * 8, (dy + y) * 8)
  return dst
}

export const chars = (blob: Buffer): Buffer => readNcgr(blob).data
export const palette = (blob: Buffer): Uint8Array => readPalette(blob)

/** Pose d'un NCER : image au plus juste et décalage de son coin par rapport au centre du sprite. */
export function cellImage(cellBlob: Buffer, charBlob: Buffer, pal: Uint8Array, index = 0, bank = 0): Img & { x: number; y: number } {
  const ncer: Ncer = readNcer(cellBlob)
  const cell = ncer.cells[index]
  if (!cell?.oams.length) throw new Error('pose DS absente')
  const x0 = Math.min(...cell.oams.map((o) => o.x))
  const y0 = Math.min(...cell.oams.map((o) => o.y))
  const w = Math.max(...cell.oams.map((o) => o.x + o.width)) - x0
  const h = Math.max(...cell.oams.map((o) => o.y + o.height)) - y0
  // renderCell centre l'origine sur la toile : on prend une toile assez grande puis on découpe.
  const big = 2 * Math.max(Math.abs(x0), Math.abs(y0), Math.abs(x0 + w), Math.abs(y0 + h), 8)
  const px = renderCell(ncer, index, chars(charBlob), big, big)
  return { ...cut(paint(px, big, pal, bank), big / 2 + x0, big / 2 + y0, w, h), x: x0, y: y0 }
}

/**
 * Archive cherchée par la fin de son chemin (les versions traduites la rangent sous un dossier de langue),
 * avec un garde-fou : nombre de fichiers et type de quelques-uns.
 */
export function archive(rom: NdsRom, names: string[], count: number, kinds: Record<number, string>): Buffer[] {
  const path = [...rom.files.keys()].find((k) => names.some((n) => k === n || k.endsWith('/' + n)))
  if (!path) throw new Error(`archive absente : ${names[0]}`)
  const arc = rom.narc(path)
  if (arc.length !== count) throw new Error(`archive inattendue : ${path}`)
  for (const [i, kind] of Object.entries(kinds))
    if (unpacked(arc[Number(i)]).toString('latin1', 0, 4) !== kind) throw new Error(`fichier inattendu : ${path} ${i}`)
  return arc
}
