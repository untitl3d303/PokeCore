// Liste des habitats du {#Dex} (5e génération) : un fichier par lieu (a/2/9/6) et, dans un overlay, la table
// « drapeau qui le montre, zone, fichier », trouvée par sa forme.
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Zones } from './gen5Zones'

const ARCHIVE = 'a/2/9/6'
const HEAD = 10
const ENTRY = 28
const AREAS = 57
export const HABITAT_KINDS = 3 // herbes, eau, pêche

export interface HabitatFile {
  bySeason: boolean[]
  species: { dex: number; present: boolean[][] }[] // [saison][genre d'habitat]
}

export function parseHabitat(b: Buffer): HabitatFile {
  const count = b.length >= HEAD ? b.readUInt16LE(8) : -1
  if (count < 0 || count > 30 || HEAD + count * ENTRY > b.length) throw new Error('habitat illisible')
  return {
    bySeason: [0, 1, 2].map((k) => b[k] === 1),
    species: Array.from({ length: count }, (_, i) => {
      const at = HEAD + i * ENTRY
      return { dex: b.readUInt16LE(at), present: [0, 1, 2, 3].map((s) => [0, 1, 2].map((k) => b[at + 2 + s * HABITAT_KINDS + k] === 1)) }
    })
  }
}

export interface HabitatArea {
  flag: number // numéro du jeu
  zone: number
  file: number
}

/** La table : 57 fiches de 6 octets à la suite, des zones et des fichiers tous différents. */
export function findHabitatTable(b: Buffer, zones: number, files: number): HabitatArea[] | null {
  for (let o = 0; o + AREAS * 6 <= b.length; o += 2) {
    const list: HabitatArea[] = []
    const seenZones = new Set<number>()
    const seenFiles = new Set<number>()
    for (let i = 0; i < AREAS; i++) {
      const at = o + i * 6
      const flag = b.readUInt16LE(at)
      const zone = b.readUInt16LE(at + 2)
      const file = b[at + 4]
      if (!flag || flag >= 0x1000 || zone >= zones || file >= files || b[at + 5] || seenZones.has(zone) || seenFiles.has(file)) break
      seenZones.add(zone)
      seenFiles.add(file)
      list.push({ flag, zone, file })
    }
    if (list.length === AREAS) return list
  }
  return null
}

const cache = new WeakMap<NdsRom, { area: HabitatArea; file: HabitatFile }[]>()

export function readHabitats(rom: NdsRom): { area: HabitatArea; file: HabitatFile }[] {
  let got = cache.get(rom)
  if (got) return got
  const files = rom.narc(ARCHIVE).map(unpacked)
  const zones = readGen5Zones(rom).length
  for (let i = 0; i < overlayCount(rom) && !got; i++) {
    const table = findHabitatTable(readOverlay(rom, i), zones, files.length)
    if (table) got = table.map((area) => ({ area, file: parseHabitat(files[area.file]) }))
  }
  if (!got) throw new Error('table des habitats introuvable')
  cache.set(rom, got)
  return got
}
