// Pyramide de Combat : image et cases d'un étage généré. L'étage est une mise en page « synthétique » de 32 x 32 cases ajoutée à une copie de la ROM
// (en mémoire seulement) : ainsi tout le rendu normal des cartes (image, couche du dessus, collisions, comportements, hauteurs) sert tel quel.
import { PYRAMID_MAPS, type PyramidTables } from '@shared/frontierPyramid'
import type { PyramidFloor } from '@shared/pyramidFloor'
import { createReader, renderMap, type MapTable, type Reader, type RenderedMap } from './gbaMaps'

const BASE = 0x08000000

export function renderPyramidFloor(rom: Buffer, table: MapTable, floor: PyramidFloor): { map: RenderedMap; reader: Reader } | null {
  const r0 = createReader(rom)
  const header = table.groups[26]?.[PYRAMID_MAPS.floor]
  if (header === undefined) return null
  const own = r0.off(r0.u32(header))
  const blocks = Buffer.alloc(floor.blocks.length * 2)
  floor.blocks.forEach((b, i) => blocks.writeUInt16LE(b, i * 2))
  const pad = (4 - (rom.length % 4)) % 4
  const blocksAt = rom.length + pad
  const layoutAt = blocksAt + blocks.length
  const layout = Buffer.alloc(24)
  layout.writeUInt32LE(32, 0)
  layout.writeUInt32LE(32, 4)
  layout.writeUInt32LE(r0.u32(own + 8), 8) // bordure, jeux de blocs : ceux de l'étage
  layout.writeUInt32LE(BASE + blocksAt, 12)
  layout.writeUInt32LE(r0.u32(own + 16), 16)
  layout.writeUInt32LE(r0.u32(own + 20), 20)
  const big = Buffer.concat([rom, Buffer.alloc(pad), blocks, layout])
  const reader = createReader(big)
  const ids = [...new Set(floor.blocks.map((b) => b & 0x3ff))]
  const map = renderMap(reader, header, ids, BASE + layoutAt)
  return map ? { map, reader } : null
}

export const pyramidSquareCount = (t: PyramidTables): number => t.squares.length
