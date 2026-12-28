// Pokéathlon dans la ROM : performances des espèces et prix du jour, trouvés par leur forme.
import { ATHLON_STATS, type AthlonBase, type AthlonPrize } from '../../../shared/johtoAthlon'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readMainCode } from './hgssRom'

const PERFORMANCE = 'a/1/6/9' // archive des performances (numéro supposé, forme vérifiée à la lecture)
const RECORD = 20 // 5 bases, 4 octets libres, 5 couples mini/maxi, 1 octet libre
const STORED = ['power', 'stamina', 'jump', 'skill', 'speed'] // ordre des octets
const SPECIES = 494
const MILK = 33 // Lait Meumeu : quatrième prix de chaque jour

/** Écarts des 25 natures (5 signés chacune), repérés par les deux premières. */
export function findNatureMods(code: Buffer): number[][] | null {
  const head = Buffer.from([10, 0, 0, 0, 246, 35, 221, 0, 0, 0])
  const at = code.indexOf(head)
  if (at < 0 || at + 125 > code.length) return null
  return Array.from({ length: 25 }, (_, n) => Array.from({ length: 5 }, (_, i) => code.readInt8(at + n * 5 + i)))
}

/** Espèce -> fiche : 0, 0, 1, 2, 3... (les formes en plus font des sauts). */
export function findSpeciesIndex(code: Buffer): number[] | null {
  const head = Buffer.alloc(24)
  for (let i = 0; i < 12; i++) head.writeUInt16LE(Math.max(0, i - 1), i * 2)
  for (let at = code.indexOf(head); at >= 0; at = code.indexOf(head, at + 2)) {
    if (at + SPECIES * 2 > code.length) return null
    const list = Array.from({ length: SPECIES }, (_, i) => code.readUInt16LE(at + i * 2))
    if (list.every((n, i) => i === 0 || (n >= list[i - 1] && n < 1000))) return list
  }
  return null
}

export function athlonBase(record: Buffer): AthlonBase[] | null {
  if (record.length < RECORD - 1) return null
  return ATHLON_STATS.map((stat) => {
    const i = STORED.indexOf(stat)
    return { base: record[i], lo: record[9 + i * 2], hi: record[10 + i * 2] }
  })
}

export interface AthlonPerfData {
  natureMods: number[][]
  of: (species: number, form?: number) => AthlonBase[] | null
}

const perf = new WeakMap<NdsRom, AthlonPerfData | null>()

export function athlonPerfData(rom: NdsRom): AthlonPerfData | null {
  if (!perf.has(rom)) {
    const code = readMainCode(rom)
    const natureMods = findNatureMods(code)
    const index = findSpeciesIndex(code)
    const files = rom.narc(PERFORMANCE)
    perf.set(rom, natureMods && index ? { natureMods, of: (species, form = 0) => athlonBase(files[(index[species] ?? -1) + form] ?? Buffer.alloc(0)) } : null)
  }
  return perf.get(rom)!
}

// Une liste de prix du jour : (objet, prix) jusqu'à 0xFFFF ; 6 lignes, ou 12 avec le Dex national.
function prizeList(code: Buffer, at: number): AthlonPrize[] | null {
  const list: AthlonPrize[] = []
  for (let o = at; o + 4 <= code.length && list.length <= 12; o += 4) {
    const item = code.readUInt16LE(o)
    if (item === 0xffff) return list.length === 6 || list.length === 12 ? list : null
    list.push({ item, price: code.readUInt16LE(o + 2) })
  }
  return null
}

/** Les 14 listes (dimanche à samedi, puis les mêmes avec le Dex national), rangées par leur table d'adresses. */
export function findPrizeTables(code: Buffer): AthlonPrize[][] | null {
  const found = new Map<number, AthlonPrize[]>()
  const apricorn = (n: number): boolean => n >= 485 && n <= 491
  for (let at = 0; at + 28 <= code.length; at += 2) {
    if (!apricorn(code.readUInt16LE(at)) || code.readUInt16LE(at + 2) !== 200 || code.readUInt16LE(at + 12) !== MILK || code.readUInt16LE(at + 14) !== 100) continue
    const list = prizeList(code, at)
    if (list) found.set(at, list)
  }
  if (found.size < 14) return null
  const starts = [...found.keys()]
  for (let at = 0; at + 56 <= code.length; at += 4) {
    const first = code.readUInt32LE(at)
    if (first >>> 24 !== 2) continue // adresse en mémoire de la console
    for (const start of starts) {
      const base = first - start
      const tables: AthlonPrize[][] = []
      for (let i = 0; i < 14; i++) {
        const list = found.get(code.readUInt32LE(at + i * 4) - base)
        if (!list) break
        tables.push(list)
      }
      // les sept premières sont courtes, les sept suivantes longues
      if (tables.length === 14 && tables.every((t, i) => t.length === (i < 7 ? 6 : 12))) return tables
    }
  }
  return null
}

const prizes = new WeakMap<NdsRom, AthlonPrize[][] | null>()

export function athlonPrizeTables(rom: NdsRom): AthlonPrize[][] | null {
  if (!prizes.has(rom)) {
    let tables = findPrizeTables(readMainCode(rom))
    for (let i = 0; !tables && i < overlayCount(rom); i++) tables = findPrizeTables(readOverlay(rom, i))
    prizes.set(rom, tables)
  }
  return prizes.get(rom)!
}
