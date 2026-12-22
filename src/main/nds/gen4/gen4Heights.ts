// Hauteurs du terrain (bloc « BDHC » d'un terrain) : des plaques rectangulaires, planes ou en pente, qui peuvent se
// superposer (pont au-dessus d'un passage). Unités du jeu : une case = 16, origine au centre du terrain de 32 x 32 cases.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES } from './gen4Maps'

export interface Plate {
  x0: number
  z0: number
  x1: number
  z1: number
  normal: [number, number, number]
  d: number
}

const FX = 4096

export function parsePlates(b: Buffer): Plate[] {
  if (b.length < 16 || b.toString('latin1', 0, 4) !== 'BDHC') return []
  const [points, normals, constants, plates] = [4, 6, 8, 10].map((o) => b.readUInt16LE(o))
  const nAt = 16 + points * 8
  const cAt = nAt + normals * 12
  const pAt = cAt + constants * 4
  const fx = (o: number): number => b.readInt32LE(o) / FX
  return Array.from({ length: plates }, (_, i) => {
    const [a, c, n, k] = [0, 2, 4, 6].map((o) => b.readUInt16LE(pAt + i * 8 + o))
    const xs = [fx(16 + a * 8), fx(16 + c * 8)]
    const zs = [fx(20 + a * 8), fx(20 + c * 8)]
    return {
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
      normal: [fx(nAt + n * 12), fx(nAt + n * 12 + 4), fx(nAt + n * 12 + 8)],
      d: fx(cAt + k * 4)
    }
  })
}

const cache = new WeakMap<NdsRom, Map<number, Plate[]>>()

export function readPlates(rom: NdsRom, land: number): Plate[] {
  let m = cache.get(rom)
  if (!m) cache.set(rom, (m = new Map()))
  let p = m.get(land)
  if (!p) {
    const b = rom.narc(ARCHIVES.land)[land]
    const at = 16 + b.readUInt32LE(0) + b.readUInt32LE(4) + b.readUInt32LE(8)
    m.set(land, (p = parsePlates(b.subarray(at, at + b.readUInt32LE(12)))))
  }
  return p
}

/** Hauteurs possibles au point (x, z), en unités du jeu, de la plus basse à la plus haute (altitude du bloc non comprise). */
export function heightsAt(plates: Plate[], x: number, z: number): number[] {
  const out: number[] = []
  for (const p of plates) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1 || p.normal[1] === 0) continue
    const h = -(p.normal[0] * x + p.normal[2] * z + p.d) / p.normal[1]
    if (!out.some((o) => Math.abs(o - h) < 0.5)) out.push(h)
  }
  return out.sort((a, b) => a - b)
}

/** Hauteurs au centre d'une case (0-31, 0-31) d'un terrain. */
export const tileHeights = (plates: Plate[], tx: number, tz: number): number[] => heightsAt(plates, tx * 16 - 248, tz * 16 - 248)

/** Hauteur ajoutée à tout un bloc de matrice (nombre rangé dans la matrice -> unités du jeu). */
export const blockAltitude = (altitude: number | undefined): number => (altitude ?? 0) * 8

/**
 * Pixels de décalage vers le haut par unité de hauteur. La caméra du jeu regarde à 59 degrés vers le bas avec un angle
 * de vue très étroit (8 degrés), donc presque sans perspective : une case fait 16 x 16 pixels au sol, et une hauteur h
 * remonte l'image de h * cos / sin de cet angle.
 */
export const LIFT = 0.6
