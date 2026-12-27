// Taille des blocs selon le type de carte d'une zone : presque toujours 32 cases, mais 64 dans une salle de la Ligue et
// 128 au Pont Sagiciel, dont les blocs n'ont pas de sol qui le dirait. Table du code, retrouvée par sa forme.
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readGen5Zones } from './gen5Zones'

const STRIDE = 72 // octets par type
const SIZES = [512, 1024, 2048]

/** Suites d'au moins `min` fiches qui commencent par deux tailles possibles : la première taille de chacune. */
export function findSizeTables(code: Buffer, min: number): number[][] {
  const size = (at: number): number => {
    const v = at + 8 <= code.length ? code.readUInt32LE(at) / 4096 : 0
    return SIZES.includes(v) && SIZES.includes(code.readUInt32LE(at + 4) / 4096) ? v : 0
  }
  const out: number[][] = []
  for (let at = 0; at + min * STRIDE <= code.length; at += 4) {
    if (at >= STRIDE && size(at - STRIDE)) continue // déjà dans une suite
    const table: number[] = []
    for (let v; (v = size(at + table.length * STRIDE)); ) table.push(v)
    if (table.length >= min) out.push(table)
  }
  return out
}

const cache = new WeakMap<NdsRom, number[]>()

/** Côté d'un bloc, en unités (= pixels), par type de carte (`Gen5Zone.mapType`). */
export function readGen5BlockSizes(rom: NdsRom): number[] {
  let sizes = cache.get(rom)
  if (sizes) return sizes
  const min = Math.max(...readGen5Zones(rom).map((z) => z.mapType)) + 1
  const hits: number[][] = []
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findSizeTables(readOverlay(rom, i), min))
  if (hits.length !== 1) throw new Error(`table des types de carte : ${hits.length} candidates au lieu d'une`)
  cache.set(rom, (sizes = hits[0]))
  return sizes
}
