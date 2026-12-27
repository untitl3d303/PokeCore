// Matrices de 5e génération : la grille des blocs de 32 x 32 cases (64 x 64 pour un seul), et la zone de chacun.
import type { NdsRom } from '../ndsRom'
import { readGen5Land } from './gen5Land'
import type { MapMatrix } from '../gen4/gen4Maps'

const MATRICES = 'a/0/0/9'
const EMPTY = 0xffff
const BLOCK = 32 // cases par côté, sauf exception

export function parseGen5Matrix(b: Buffer): MapMatrix {
  const flag = b.readUInt16LE(0)
  const width = b.readUInt16LE(4)
  const height = b.readUInt16LE(6)
  const size = width * height
  const want = 8 + size * 4 * (flag === 1 ? 2 : 1)
  if (b.length !== want) throw new Error(`matrice illisible : ${b.length} octets au lieu de ${want}`)
  const grid = (at: number): number[] =>
    Array.from({ length: size }, (_, i) => {
      const v = b.readUInt32LE(at + i * 4)
      return v === 0xffffffff ? EMPTY : v
    })
  return { width, height, prefix: '', zones: flag === 1 ? grid(8 + size * 4) : null, altitudes: null, lands: grid(8) }
}

export const readGen5Matrix = (rom: NdsRom, id: number): MapMatrix => parseGen5Matrix(rom.narc(MATRICES)[id])

export interface Gen5Block {
  bx: number
  bz: number
  land: number
}

/** Côté en cases des blocs d'une matrice, lu dans le sol du premier qui en a un. */
export function gen5BlockSize(rom: NdsRom, m: MapMatrix): number {
  for (const land of m.lands) {
    const ground = land === EMPTY ? undefined : readGen5Land(rom, land).ground[0]
    if (ground) return ground.readUInt16LE(0)
  }
  return BLOCK
}

/** Bloc qui contient la case (tx, tz) de la matrice ; null hors matrice ou dans le vide. `size` : `gen5BlockSize`. */
export function blockAt(m: MapMatrix, tx: number, tz: number, size = BLOCK): (Gen5Block & { index: number; zone: number }) | null {
  const bx = Math.floor(tx / size)
  const bz = Math.floor(tz / size)
  if (bx < 0 || bz < 0 || bx >= m.width || bz >= m.height) return null
  const index = bz * m.width + bx
  const land = m.lands[index]
  return land === EMPTY ? null : { bx, bz, index, land, zone: m.zones?.[index] ?? EMPTY }
}

/** Blocs d'une zone (sans grille de zones, toute la matrice est à la zone qui l'ouvre). */
export function zoneBlocks(m: MapMatrix, zone: number): Gen5Block[] {
  return m.lands.flatMap((land, i) =>
    land === EMPTY || (m.zones && m.zones[i] !== zone) ? [] : [{ bx: i % m.width, bz: Math.floor(i / m.width), land }]
  )
}
