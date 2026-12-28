// Une carte virtuelle du Souterrain : un bloc de la matrice de sa zone, relié aux blocs voisins.
import type { MapConnection } from '@shared/maps'
import { EMPTY_EVENTS } from '@shared/mapEvents'
import { sinnohMapId } from '@shared/sinnoh'
import { isUnderZone, UNDER_ZONE, underBlockOf, underZone } from '../../../shared/sinnohUnder'
import type { NdsRom } from '../ndsRom'
import { readMatrix, readTiles, readZoneHeaders, type MapMatrix } from './gen4Maps'
import { assembleZone } from './gen4Zone'
import { heightsOf, type SinnohMap } from './sinnohMap'
import { cellOf, relief, wallCodes } from './sinnohTiles'

const EMPTY = 0xffff

/** Matrice du Souterrain ; null si l'en-tête n'y ressemble pas (grande matrice à part de celle du monde). */
export function underMatrix(rom: NdsRom): MapMatrix | null {
  const header = readZoneHeaders(rom)[UNDER_ZONE]
  if (!header || header.matrix === 0) return null
  const m = readMatrix(rom, header.matrix)
  return m.lands.filter((l) => l !== EMPTY).length >= 16 ? m : null
}

/** Le bloc d'une carte virtuelle ; null hors de la matrice ou vide. */
export function underBlock(m: MapMatrix, zone: number): { x: number; z: number; land: number } | null {
  if (!isUnderZone(zone)) return null
  const { x, z } = underBlockOf(zone)
  if (x >= m.width || z >= m.height) return null
  const land = m.lands[z * m.width + x]
  return land === EMPTY ? null : { x, z, land }
}

/** Case libre la plus proche de (x, z) dans le bloc ; null si tout est mur. */
export function underFree(rom: NdsRom, land: number, x: number, z: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null
  let dist = Infinity
  readTiles(rom, land).forEach((t, i) => {
    const d = Math.abs((i % 32) - x) + Math.abs(Math.floor(i / 32) - z)
    if (!t.blocked && d < dist) {
      dist = d
      best = { x: i % 32, y: Math.floor(i / 32) }
    }
  })
  return best
}

export function underMap(rom: NdsRom, zone: number): SinnohMap {
  const m = underMatrix(rom)
  const block = m && underBlock(m, zone)
  if (!m || !block) throw new Error(`bloc du Souterrain introuvable : ${zone}`)
  const map = assembleZone([block], (land) => readTiles(rom, land))
  const { width, height } = map
  const cells = map.tiles.map((t) => cellOf(t, false))
  const collision = cells.map((c) => c.coll)
  const { elevations, lift, liftOver, cliffs } = relief(heightsOf(rom, m, map), map.tiles, collision, width, true)
  const sides = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]] as const
  const connections: MapConnection[] = []
  for (const [dir, dx, dz] of sides) {
    const to = underZone(block.x + dx, block.z + dz)
    if (block.x + dx < 0 || block.z + dz < 0 || !underBlock(m, to)) continue
    const at = { x: dx * 32, y: dz * 32 }
    connections.push({ dir, at, offset: dir === 'up' || dir === 'down' ? at.x : at.y, ...sinnohMapId(to) })
  }
  return {
    width,
    height,
    collision,
    elevations,
    lift,
    liftOver,
    wildAttr: cells.map(() => 0), // aucune rencontre
    walls: wallCodes(cells.map((c, i) => c.closed | cliffs[i]), width),
    warps: [],
    connections,
    bikeOk: false,
    flyOk: false,
    runOk: true,
    mapsec: readZoneHeaders(rom)[UNDER_ZONE].place,
    objects: [],
    scriptIr: null,
    events: EMPTY_EVENTS,
    anim: null,
    pcs: [],
    dsUnder: true
  }
}
