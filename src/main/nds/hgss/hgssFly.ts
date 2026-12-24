// HeartGold : table des retours (Centre après une défaite, case d'arrivée en Vol) du code principal, et liste des lieux
// de la carte (module de l'appareil de poche). Les deux sont retrouvées par leur forme. `rom` = la vue rendue par asGen4.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readZoneHeaders } from '../gen4/gen4Maps'
import { readZone } from '../gen4/gen4Zone'
import type { FlySpot } from '../gen4/sinnohFly'

export interface HgssSpawn {
  visitFlag: number // rang du drapeau « déjà visité » du jeu
  blackout: boolean // lieu de retour après une défaite
  fly: boolean // destination de Vol
  death: { zone: number; x: number; y: number } // dans le Centre
  arrive: { zone: number; x: number; y: number } // dehors, comptée depuis le coin de la zone
}

// Fiche : drapeau, deux oui/non (u8) ; retour (zone u16, x u8, z u8) ; Vol (zone, x, z) ; sortie spéciale (zone, x, z).
const SPAWN = 18
const MIN_SPAWNS = 20
const FLAGS = 38

function spawnOffsets(code: Buffer, zones: number): number[] {
  const u = (at: number): number => code.readUInt16LE(at)
  const zone = (at: number): boolean => u(at) > 0 && u(at) < zones
  const tile = (at: number): boolean => u(at) > 0 && u(at) < 2048
  const record = (o: number): boolean =>
    o + SPAWN <= code.length && code[o] < FLAGS && code[o + 1] <= 3 && zone(o + 2) && code[o + 4] < 64 && code[o + 5] < 64 &&
    zone(o + 6) && tile(o + 8) && tile(o + 10) && zone(o + 12) && tile(o + 14) && tile(o + 16)
  const found: number[][] = []
  for (let start = 0; start + SPAWN * MIN_SPAWNS <= code.length; start += 2) {
    const list: number[] = []
    const seen = new Set<number>()
    for (let o = start; record(o) && !seen.has(code[o]); o += SPAWN) {
      seen.add(code[o])
      list.push(o)
    }
    if (list.length >= MIN_SPAWNS) {
      found.push(list)
      start += list.length * SPAWN - 2
    }
  }
  if (found.length !== 1) throw new Error(`table des retours : ${found.length} candidates au lieu d'une`)
  return found[0]
}

export function hgssSpawns(rom: NdsRom): HgssSpawn[] {
  const zones = readZoneHeaders(rom)
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  return spawnOffsets(code, zones.length).map((o) => {
    const zone = code.readUInt16LE(o + 6)
    const tiles = readZone(rom, zones[zone])
    return {
      visitFlag: code[o],
      blackout: (code[o + 1] & 1) !== 0,
      fly: (code[o + 1] & 2) !== 0,
      death: { zone: code.readUInt16LE(o + 2), x: code[o + 4], y: code[o + 5] },
      arrive: { zone, x: code.readUInt16LE(o + 8) - tiles.originX, y: code.readUInt16LE(o + 10) - tiles.originZ }
    }
  })
}

/** Cases d'arrivée du Vol, sous la même forme que celles de Platine. */
export function hgssFlySpots(rom: NdsRom): FlySpot[] {
  const zones = readZoneHeaders(rom)
  return hgssSpawns(rom)
    .filter((s) => s.fly)
    .map((s) => ({ ...s.arrive, place: zones[s.arrive.zone].place }))
}

export interface HgssMapSpot {
  zone: number
  x: number // bloc de la grande matrice
  y: number // bloc + HGSS_MAP_ROW
  w: number
  h: number
}

/** La liste des lieux compte les lignes deux blocs plus bas que la matrice. */
export const HGSS_MAP_ROW = 2
const SPOT = 16
const MIN_SPOTS = 40

const spots = new WeakMap<NdsRom, HgssMapSpot[]>()

/** Rectangles des lieux, dans l'ordre du jeu : le premier qui couvre une case la nomme. */
export function hgssMapSpots(rom: NdsRom): HgssMapSpot[] {
  let out = spots.get(rom)
  if (out) return out
  const zones = readZoneHeaders(rom).length
  const found: HgssMapSpot[][] = []
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const record = (o: number): boolean => {
      if (o + SPOT > b.length) return false
      const zone = b.readUInt16LE(o)
      const size = b.readUInt16LE(o + 4)
      return zone > 0 && zone < zones && b[o + 2] > 0 && b[o + 2] < 64 && b[o + 3] < 32 && (size & 15) > 0 && ((size >> 4) & 15) > 0
    }
    for (let start = 0; start + SPOT * MIN_SPOTS <= b.length; start += 2) {
      let n = 0
      while (record(start + n * SPOT)) n++
      if (n < MIN_SPOTS) continue
      found.push(
        Array.from({ length: n }, (_, i) => {
          const o = start + i * SPOT
          const size = b.readUInt16LE(o + 4)
          return { zone: b.readUInt16LE(o), x: b[o + 2], y: b[o + 3], w: size & 15, h: (size >> 4) & 15 }
        })
      )
      start += n * SPOT - 2
    }
  }
  if (found.length !== 1) throw new Error(`liste des lieux de la carte : ${found.length} candidates au lieu d'une`)
  spots.set(rom, (out = found[0]))
  return out
}
