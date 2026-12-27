// Hauteurs du sol de 5e génération : chaque case désigne une pente (vecteur unitaire) et une hauteur dans deux tables
// rangées à la suite dans un module de code, retrouvées par leur forme.
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { GEN5_LANDS, parseGen5Ground, parseGen5Land, parseGen5RdGround, readGen5Land } from './gen5Land'

const FX = 4096

export interface Gen5Planes {
  slopes: Buffer // 3 x i16 par pente
  heights: Buffer // i32 par hauteur (longueur inconnue : jusqu'à la fin du module)
}

/** Plus grande pente désignée par les sols WB et GC. */
export function maxSlope(rom: NdsRom): number {
  let max = 0
  for (const b of rom.narc(GEN5_LANDS)) {
    const l = parseGen5Land(b)
    if (l.kind !== 'WB' && l.kind !== 'GC') continue
    for (const g of l.ground.map(parseGen5Ground)) {
      for (const c of g.cells) if (c.shape !== 2 && c.slope > max) max = c.slope
      for (const c of g.cuts) max = Math.max(max, c.slopes[0], c.slopes[1])
    }
  }
  return max
}

const isUnit = (b: Buffer, o: number): boolean => {
  const x = b.readInt16LE(o)
  const y = b.readInt16LE(o + 2)
  const z = b.readInt16LE(o + 4)
  const s = x * x + y * y + z * z
  return s >= (FX - 12) ** 2 && s <= (FX + 12) ** 2
}

/** Suites d'au moins `min` vecteurs unitaires commençant par un vertical : position et nombre. */
export function findSlopeTables(code: Buffer, min: number): { at: number; count: number }[] {
  const out: { at: number; count: number }[] = []
  for (let at = 0; at + min * 6 <= code.length; at += 2) {
    // test rapide : x et z nuls pour le premier
    if (code[at] || code[at + 1] || code[at + 4] || code[at + 5] || !isUnit(code, at)) continue
    let count = 1
    while (at + count * 6 + 6 <= code.length && isUnit(code, at + count * 6)) count++
    if (count < min) continue
    out.push({ at, count })
    at += count * 6 - 2
  }
  return out
}

const cache = new WeakMap<NdsRom, Gen5Planes>()

export function readGen5Planes(rom: NdsRom): Gen5Planes {
  let p = cache.get(rom)
  if (p) return p
  const min = maxSlope(rom) + 1
  const hits: Gen5Planes[] = []
  for (let i = 0; i < overlayCount(rom); i++) {
    const code = readOverlay(rom, i)
    for (const { at, count } of findSlopeTables(code, min)) {
      const end = at + count * 6
      const from = (end + 3) & ~3
      hits.push({ slopes: code.subarray(at, end), heights: code.subarray(from, from + ((code.length - from) & ~3)) })
    }
  }
  if (hits.length !== 1) throw new Error(`table des pentes : ${hits.length} candidates au lieu d'une`)
  cache.set(rom, (p = hits[0]))
  return p
}

/** Hauteur au point (x, z), en unités du jeu depuis le coin nord-ouest du bloc (une case = 16). Sans sol : 0. */
export function gen5HeightAt(rom: NdsRom, land: number, x: number, z: number, layer = 0): number {
  const l = readGen5Land(rom, land)
  if (l.kind === 'NG') return 0
  const b = l.ground[layer]
  if (!b) throw new Error(`terrain ${land} : pas de couche ${layer}`)
  const g = l.kind === 'RD' ? rdGround(b) : ground(b)
  const cx = Math.min(g.width - 1, Math.max(0, Math.floor(x / 16)))
  const cz = Math.min(g.height - 1, Math.max(0, Math.floor(z / 16)))
  const dx = x - cx * 16
  const dz = z - cz * 16
  // plan 0 : la moitié près de l'origine (diagonale 0) ou celle où x > z (diagonale 1)
  const half = (diagonal: number): 0 | 1 => ((diagonal ? dx > dz : dx + dz < 16) ? 0 : 1)
  // le plan est donné depuis le centre du bloc, z de la normale à l'envers
  const solve = (nx: number, ny: number, nz: number, d: number): number =>
    -(d + nx * (x - g.width * 8) - nz * (z - g.height * 8)) / ny
  if ('planes' in g.cells[0]) {
    const c = (g as RdGround).cells[cz * g.width + cx]
    const p = c.planes[half(c.diagonal)]
    return solve(p.normal[0] / FX, p.normal[1] / FX, p.normal[2] / FX, p.offset / FX)
  }
  const w = g as WbGround
  const c = w.cells[cz * w.width + cx]
  let slope = c.slope
  let height = c.height
  if (c.shape === 2) {
    const cut = w.cuts[c.height]
    const k = half(c.diagonal)
    slope = cut.slopes[k]
    height = cut.heights[k]
  } else if (c.shape !== 0) return 0
  const { slopes, heights } = readGen5Planes(rom)
  const n = (k: number): number => slopes.readInt16LE(slope * 6 + k) / FX
  return solve(n(0), n(2), n(4), heights.readInt32LE(height * 4) / FX)
}

type WbGround = ReturnType<typeof parseGen5Ground>
type RdGround = ReturnType<typeof parseGen5RdGround>

// le sol est relu à chaque point d'une image : gardé décodé
function decoded<T>(parse: (b: Buffer) => T): (b: Buffer) => T {
  const all = new WeakMap<ArrayBufferLike, Map<number, T>>()
  return (b) => {
    let m = all.get(b.buffer)
    if (!m) all.set(b.buffer, (m = new Map()))
    let g = m.get(b.byteOffset)
    if (!g) m.set(b.byteOffset, (g = parse(b)))
    return g
  }
}
const ground = decoded(parseGen5Ground)
const rdGround = decoded(parseGen5RdGround)
