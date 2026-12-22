// Une zone entière : les cases de ses blocs dans sa matrice, à coordonnées « matrice » (celles des évènements).
import { isGen4Distortion } from '../../../shared/gen4Songs'
import type { NdsRom } from '../ndsRom'
import { distortionLayout } from './gen4DistortionMap'
import { readMatrix, readTiles, type MapMatrix, type ZoneHeader } from './gen4Maps'
import type { Tile } from './gen4Tiles'

const BLOCK = 32
const EMPTY = 0xffff

export interface ZoneMap {
  originX: number // position de la première case dans la matrice
  originZ: number
  width: number
  height: number
  tiles: (Tile | null)[] // ligne par ligne ; null = hors de la zone (voisine ou vide)
}

/** Blocs d'une matrice qui appartiennent à la zone (toute la matrice si elle ne les attribue pas). */
export function zoneBlocks(m: MapMatrix, zone: number): { x: number; z: number; land: number }[] {
  const all = m.lands.map((land, i) => ({ x: i % m.width, z: Math.floor(i / m.width), land, owner: m.zones?.[i] }))
  return all.filter((b) => b.land !== EMPTY && (b.owner === undefined || b.owner === zone)).map(({ x, z, land }) => ({ x, z, land }))
}

export function assembleZone(blocks: { x: number; z: number; land: number }[], tilesOf: (land: number) => Tile[]): ZoneMap {
  if (!blocks.length) throw new Error('zone sans aucun bloc dans sa matrice')
  const x0 = Math.min(...blocks.map((b) => b.x))
  const z0 = Math.min(...blocks.map((b) => b.z))
  const width = (Math.max(...blocks.map((b) => b.x)) - x0 + 1) * BLOCK
  const height = (Math.max(...blocks.map((b) => b.z)) - z0 + 1) * BLOCK
  const tiles = new Array<Tile | null>(width * height).fill(null)
  for (const b of blocks) {
    const own = tilesOf(b.land)
    const corner = (b.z - z0) * BLOCK * width + (b.x - x0) * BLOCK
    own.forEach((t, i) => (tiles[corner + Math.floor(i / BLOCK) * width + (i % BLOCK)] = t))
  }
  return { originX: x0 * BLOCK, originZ: z0 * BLOCK, width, height, tiles }
}

export function readZone(rom: NdsRom, zone: ZoneHeader): ZoneMap {
  if (isGen4Distortion(zone.id)) { // Monde Distorsion : sol et murs dépliés
    const layout = distortionLayout(rom, zone)
    if (layout) return layout.zone
  }
  return assembleZone(zoneBlocks(readMatrix(rom, zone.matrix), zone.id), (land) => readTiles(rom, land))
}

/** Case aux coordonnées d'un évènement. */
export function tileAt(map: ZoneMap, x: number, z: number): Tile | null {
  const i = x - map.originX
  const j = z - map.originZ
  return i < 0 || j < 0 || i >= map.width || j >= map.height ? null : map.tiles[j * map.width + i]
}
