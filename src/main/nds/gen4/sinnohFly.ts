// Destinations du Vol : la table des retours du code principal (Centre après une défaite, case d'arrivée en Vol),
// retrouvée par sa forme : une suite de fiches de 16 octets.
import type { NdsRom } from '../ndsRom'
import { readZoneHeaders } from './gen4Maps'
import { readZone } from './gen4Zone'

export interface FlySpot {
  zone: number // zone d'arrivée (extérieur)
  x: number // case dans la zone
  y: number
  place: number // numéro du lieu (nom)
}

const SIZE = 16
const MIN = 18 // la vraie table en a une vingtaine

// Fiche : retour (zone, x, z), Vol (zone, x, z), deux oui/non, numéro de « première visite ».
function record(b: Buffer, o: number, zones: number): boolean {
  if (o + SIZE > b.length) return false
  const u = (at: number): number => b.readUInt16LE(o + at)
  return (
    u(0) > 0 && u(0) < zones && u(2) > 0 && u(2) < 32 && u(4) > 0 && u(4) < 32 &&
    u(6) > 0 && u(6) < zones && u(8) > 0 && u(8) < 2048 && u(10) > 0 && u(10) < 2048 &&
    b[o + 12] <= 1 && b[o + 13] <= 1 && u(14) < 80
  )
}

export function findFlyTable(code: Buffer, zones: number): number[] {
  const found: { at: number; n: number }[] = []
  for (let o = 0; o + SIZE * MIN <= code.length; o += 2) {
    let n = 0
    const firsts = new Set<number>()
    while (record(code, o + n * SIZE, zones)) {
      const first = code.readUInt16LE(o + n * SIZE + 14)
      if (firsts.has(first)) break
      firsts.add(first)
      n++
    }
    if (n >= MIN) {
      found.push({ at: o, n })
      o += n * SIZE - 2
    }
  }
  if (found.length !== 1) throw new Error(`table du Vol : ${found.length} candidates au lieu d'une`)
  return Array.from({ length: found[0].n }, (_, i) => found[0].at + i * SIZE)
}

export function flySpots(rom: NdsRom): FlySpot[] {
  const zones = readZoneHeaders(rom)
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  return findFlyTable(code, zones.length).map((o) => {
    const zone = code.readUInt16LE(o + 6)
    const tiles = readZone(rom, zones[zone])
    return { zone, x: code.readUInt16LE(o + 8) - tiles.originX, y: code.readUInt16LE(o + 10) - tiles.originZ, place: zones[zone].place }
  })
}
