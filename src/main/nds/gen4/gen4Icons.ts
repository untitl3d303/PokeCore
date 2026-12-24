// Icônes Platine : créatures (menu d'équipe, 2 images de 32x32) et objets du sac (32x32).
// Les deux correspondances sont dans le programme de la console et se retrouvent par leur structure :
// - la banque de couleurs de chaque icône de créature (un octet 0..2 par icône) ;
// - pour chaque objet, 4 u16 : fiche, image, palette, ancien numéro.
import { unpacked, type NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { creatureFormCount, creatureImage, findRomFile, SPECIES_COUNT } from './gen4Creatures'
import { colorize, crop, readNcgr, readPalette, tilesToIndexed, type NdsImage } from './gen4Gfx'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

const creatureArchive = (rom: NdsRom): Buffer[] => rom.narc(findRomFile(rom, /\/pl_[a-z]+_icon\.narc$/))
const itemArchive = (rom: NdsRom): Buffer[] => rom.narc('itemtool/itemdata/item_icon.narc')

// Rangement des icônes : 0 à 493 = numéros nationaux, puis les deux œufs, puis les formes (à partir de la 1).
const EGG = SPECIES_COUNT + 1
const FORM_START: Record<number, number> = { 386: 496, 201: 500, 412: 527, 413: 529, 422: 531, 423: 532, 487: 533, 492: 534, 479: 535 }
const ICON_COUNT = 540

// Numéro d'icône d'une espèce et d'une forme ; les formes sans icône à part gardent celle de base.
export function iconIndex(numero: number, form: number): number {
  const first = FORM_START[numero]
  return first === undefined || form === 0 ? numero : first + form - 1
}

// Fichier de la première icône : il suit les palettes et les découpages communs (première image de l'archive).
function firstIcon(arc: Buffer[]): number {
  return arc.findIndex((b) => unpacked(b).toString('latin1', 0, 4) === 'RGCN')
}

function iconFrame(arc: Buffer[], index: number, frame: number): Uint8Array {
  const { data } = readNcgr(arc[firstIcon(arc) + index])
  return crop(tilesToIndexed(data, 32, 64), 32, 0, frame * 32, 32, 32)
}

// Couleur moyenne des pixels opaques.
function mean(rgba: Uint8Array): number[] {
  const m = [0, 0, 0]
  let n = 0
  for (let i = 0; i < rgba.length; i += 4)
    if (rgba[i + 3]) {
      for (let k = 0; k < 3; k++) m[k] += rgba[i + k]
      n++
    }
  return m.map((v) => v / Math.max(1, n))
}

// Plusieurs suites d'octets 0..2 existent : on garde la position où la banque lue colle le mieux
// à la couleur de l'image de combat (échantillon d'une espèce sur 4).
const bankTables = new WeakMap<NdsRom, Buffer>()
export function iconBankTable(rom: NdsRom): Buffer {
  const known = bankTables.get(rom)
  if (known) return known
  const arc = creatureArchive(rom)
  const pal = readPalette(arc[0])
  const wanted: [number, number][] = []
  for (let n = 1; n <= SPECIES_COUNT; n += 4) {
    const px = iconFrame(arc, n, 0)
    const face = mean(creatureImage(rom, n)!.rgba)
    let best = 0
    let dist = Infinity
    for (let bank = 0; bank < 3; bank++) {
      const m = mean(colorize(px, 32, pal, bank).rgba)
      const d = Math.hypot(m[0] - face[0], m[1] - face[1], m[2] - face[2])
      if (d < dist) {
        dist = d
        best = bank
      }
    }
    wanted.push([n, best])
  }
  const a = readArm9(rom)
  let bestAt = -1
  let bestScore = 0
  for (let start = 0, i = 0; i <= a.length; i++) {
    if (i < a.length && a[i] <= 2) continue
    for (let at = start; at + ICON_COUNT <= i; at++) {
      let score = 0
      for (const [n, bank] of wanted) if (a[at + n] === bank) score++
      if (score > bestScore) {
        bestScore = score
        bestAt = at
      }
    }
    start = i + 1
  }
  // La couleur moyenne se trompe parfois : la bonne position dépasse 60 %, les autres restent sous 50 %.
  if (bestScore < wanted.length * 0.6) throw new Error('table des palettes d icônes introuvable')
  const table = a.subarray(bestAt, bestAt + ICON_COUNT)
  bankTables.set(rom, table)
  return table
}

function icon(rom: NdsRom, index: number, frame: number): NdsImage {
  const arc = creatureArchive(rom)
  return colorize(iconFrame(arc, index, frame), 32, readPalette(arc[0]), iconBankTable(rom)[index])
}

/** Icône d'équipe 32x32 (frame 0 ou 1) ; null si le numéro, la forme ou l'image n'existe pas. */
export function creatureIcon(rom: NdsRom, numero: number, o: { form?: number; frame?: number } = {}): NdsImage | null {
  const form = o.form ?? 0
  const frame = o.frame ?? 0
  if (!Number.isInteger(numero) || numero < 1 || numero > SPECIES_COUNT || (frame !== 0 && frame !== 1)) return null
  if (!Number.isInteger(form) || form < 0 || form >= creatureFormCount(numero)) return null
  return icon(rom, iconIndex(numero, form), frame)
}

/** Icône de l'œuf (`special` = l'œuf de la créature marine). */
export const eggIcon = (rom: NdsRom, special = false, frame: 0 | 1 = 0): NdsImage => icon(rom, EGG - (special ? 0 : 1), frame)

export interface ItemIconEntry {
  data: number
  image: number
  palette: number
  oldId: number
}

// La plus longue suite de fiches dont l'image et la palette sont bien une image et une palette de l'archive.
const itemTables = new WeakMap<NdsRom, ItemIconEntry[]>()
export function itemIconTable(rom: NdsRom): ItemIconEntry[] {
  const known = itemTables.get(rom)
  if (known) return known
  const arc = itemArchive(rom)
  const kind = arc.map((b) => unpacked(b).toString('latin1', 0, 4))
  const a = readArm9(rom)
  const ok = (o: number): boolean =>
    o + 8 <= a.length && a.readUInt16LE(o) < 1000 && kind[a.readUInt16LE(o + 2)] === 'RGCN' && kind[a.readUInt16LE(o + 4)] === 'RLCN'
  let from = 0
  let count = 0
  for (let phase = 0; phase < 8; phase += 2)
    for (let o = phase, start = phase; o <= a.length; o += 8) {
      if (ok(o)) continue
      if ((o - start) / 8 > count) {
        from = start
        count = (o - start) / 8
      }
      start = o + 8
    }
  if (count < 100) throw new Error('table des objets introuvable')
  const table = Array.from({ length: count }, (_, i) => {
    const o = from + i * 8
    return { data: a.readUInt16LE(o), image: a.readUInt16LE(o + 2), palette: a.readUInt16LE(o + 4), oldId: a.readUInt16LE(o + 6) }
  })
  itemTables.set(rom, table)
  return table
}

/** Icône 32x32 d'un objet (numéro d'objet de la 4e génération) ; null si le numéro n'existe pas. */
export function itemIcon(rom: NdsRom, item: number): NdsImage | null {
  const e = itemIconTable(rom)[item]
  if (!e) return null
  const arc = itemArchive(rom)
  return colorize(tilesToIndexed(readNcgr(arc[e.image]).data, 32, 32), 32, readPalette(arc[e.palette]))
}

/** Noms français des objets (indice = numéro d'objet). */
export function itemNames(rom: NdsRom): string[] {
  const count = itemIconTable(rom).length
  const hit = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find((t) => t.length === count && t[17] === 'Potion')
  if (!hit) throw new Error('banque de texte introuvable : objets')
  return hit
}
