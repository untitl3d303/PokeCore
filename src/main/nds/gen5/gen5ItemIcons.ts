// Icônes des objets de Blanc 2 (32x32, 16 couleurs). La correspondance objet -> (image, palette) est dans le programme :
// une paire de u16 par objet, retrouvée par sa structure (la plus longue suite de paires image puis palette).
import { unpacked, type NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { colorize, readNcgr, readPalette, tilesToIndexed, type NdsImage } from '../gen4/gen4Gfx'

const ICONS = 'a/0/2/5'
const ITEMS = 639

const tables = new WeakMap<NdsRom, [number, number][]>()

export function gen5IconTable(rom: NdsRom): [number, number][] {
  const known = tables.get(rom)
  if (known) return known
  const kind = rom.narc(ICONS).map((b) => unpacked(b).toString('latin1', 0, 4))
  const find = (code: Buffer): [number, number][] | null => {
    const ok = (o: number): boolean => kind[code.readUInt16LE(o)] === 'RGCN' && kind[code.readUInt16LE(o + 2)] === 'RLCN'
    for (const phase of [0, 2]) {
      let start = phase
      for (let o = phase; o + 4 <= code.length; o += 4) {
        if (!ok(o)) start = o + 4
        else if ((o + 4 - start) / 4 === ITEMS) return Array.from({ length: ITEMS }, (_, i) => [code.readUInt16LE(start + i * 4), code.readUInt16LE(start + i * 4 + 2)])
      }
    }
    return null
  }
  let table = find(readArm9(rom))
  for (let i = 0; !table && i < overlayCount(rom); i++) table = find(readOverlay(rom, i))
  if (!table) throw new Error("table des icônes d'objets introuvable")
  tables.set(rom, table)
  return table
}

/** Icône de l'objet n (numéro de la ROM) ; null si le numéro n'existe pas. */
export function unysItemIconImage(rom: NdsRom, item: number): NdsImage | null {
  const e = gen5IconTable(rom)[item]
  if (!e) return null
  const arc = rom.narc(ICONS)
  return colorize(tilesToIndexed(readNcgr(unpacked(arc[e[0]])).data, 32, 32), 32, readPalette(unpacked(arc[e[1]])))
}
