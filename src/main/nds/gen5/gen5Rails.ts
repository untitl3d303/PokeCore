// Zones à rails de 5e génération (chemins courbes) : une table de paires dans le code, retrouvée par sa forme.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'

const RAILS = 'a/1/1/0' // une fiche par rail
const ZONES = 'a/0/1/2'
const ZONE_SIZE = 48
const COUNT = 28

export interface Gen5RailZone {
  zone: number
  rail: number
}

/**
 * Suites de 28 mots de 16 bits (zone sur 11 bits, rail sur 5) : zones existantes toutes différentes, rails existants
 * et tous employés.
 */
export function findRailTables(code: Buffer, zones: number, rails: number): Gen5RailZone[][] {
  const out: Gen5RailZone[][] = []
  for (let at = 0; at + COUNT * 2 <= code.length; at += 2) {
    const seen = new Set<number>()
    const used = new Set<number>()
    const table: Gen5RailZone[] = []
    for (let i = 0; i < COUNT; i++) {
      const v = code.readUInt16LE(at + i * 2)
      const zone = v & 0x7ff
      const rail = v >> 11
      if (zone >= zones || rail >= rails || seen.has(zone)) break
      seen.add(zone)
      used.add(rail)
      table.push({ zone, rail })
    }
    if (table.length === COUNT && used.size === rails) out.push(table)
  }
  return out
}

const cache = new WeakMap<NdsRom, Gen5RailZone[]>()

export function readGen5RailZones(rom: NdsRom): Gen5RailZone[] {
  let table = cache.get(rom)
  if (table) return table
  const zones = rom.narc(ZONES)[0].length / ZONE_SIZE
  const rails = rom.narc(RAILS).length
  const hits = findRailTables(readArm9(rom), zones, rails)
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findRailTables(readOverlay(rom, i), zones, rails))
  if (hits.length !== 1) throw new Error(`table des rails : ${hits.length} candidates au lieu d'une`)
  cache.set(rom, (table = hits[0]))
  return table
}
