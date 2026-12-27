// Lieux à rails ramenés à des cases : le héros d'origine suit des lignes droites ou courbes, larges de quelques cases ;
// ici, chaque case touchée par une ligne prend le sol de la ligne, à sa hauteur. On y marche donc à plat, comme ailleurs.
import type { NdsRom } from '../ndsRom'
import type { Gen5RailPos } from './gen5Events'
import type { Gen5Tile } from './gen5Land'
import { readGen5RailLines, type Gen5RailLine, type Gen5RailLines, type V3 } from './gen5RailFile'
import { readGen5RailZones } from './gen5Rails'
import type { Stack } from './unysTiles'

const TILE = 16
const STEP = 0.25 // finesse du parcours d'une ligne, en cases
const NEAR = 0.5 // une ligne libre ouvre la case si elle passe à cette distance du milieu
const LEVEL = 40 // plus loin en hauteur : un autre étage (un escalier monte de 16 par case)
const SEA_FLOOR = 0xb0 // fond de l'eau : on y marche
const BLOCKED = 1 // drapeaux de case
const WATER = 2
const LEDGE = 0x72 // rebords (72 à 75) : simple sol pour l'instant, on y passe dans les deux sens (U14)

/** Côtés dans le sens des aiguilles, et ce qu'ils valent dans les fiches de passage (1 nord, 2 sud, 3 ouest, 4 est). */
const VECTORS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const WARP_SIDE = [1, 4, 2, 3]

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Point d'une ligne, `front` et `side` en cases ; et le sens de la marche à cet endroit. */
export function at(f: Gen5RailLines, l: Gen5RailLine, front: number, side: number): { pos: V3; dir: [number, number] } {
  const [a, b] = [f.points[l.from], f.points[l.to]]
  const curve = l.curve
  const bend = (t: number): V3 => {
    const line: V3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
    if (!curve) return line
    const c = curve.center
    const flat = curve.kind === 1
    const p: V3 = [a[0] - c[0], flat ? 0 : a[1] - c[1], a[2] - c[2]]
    const q: V3 = [b[0] - c[0], flat ? 0 : b[1] - c[1], b[2] - c[2]]
    const [lp, lq] = [Math.hypot(...p), Math.hypot(...q)]
    const angle = Math.acos(Math.max(-1, Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (lp * lq || 1))))
    if (angle < 1e-3) return line
    const k = mix(lp, lq, t) / Math.sin(angle)
    const [u, v] = [(Math.sin((1 - t) * angle) * k) / lp, (Math.sin(t * angle) * k) / lq]
    return [c[0] + p[0] * u + q[0] * v, flat ? line[1] : c[1] + p[1] * u + q[1] * v, c[2] + p[2] * u + q[2] * v]
  }
  const t = front / l.length
  const pos = bend(t)
  const [p, q] = [bend(t - 0.01), bend(t + 0.01)]
  const n = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1
  const dir: [number, number] = [(q[0] - p[0]) / n, (q[2] - p[2]) / n]
  // côté positif = à droite de la marche
  return { pos: [pos[0] - dir[1] * side * TILE, pos[1], pos[2] + dir[0] * side * TILE], dir }
}

/** Côté du monde (rang dans VECTORS) d'un côté du rail : la marche y porte le nom `l.dir` (1 haut, puis en tournant). */
function sideOf(l: Gen5RailLine, dir: [number, number], railSide: number): number {
  let [x, z] = dir
  for (let k = (railSide - l.dir + 4) & 3; k > 0; k--) [x, z] = [-z, x]
  const dots = VECTORS.map(([vx, vz]) => vx * x + vz * z)
  return dots.indexOf(Math.max(...dots))
}

interface Sample {
  tile: Gen5Tile
  h: number
  far: number // distance au milieu de la case, en cases
}

export interface UnysRails {
  cells: Map<string, Stack> // « x,z » en cases de la matrice
  box: { x0: number; z0: number; x1: number; z1: number } // compris
  /** Positions libres, une par case, la plus proche du milieu : l'inverse de `place`. */
  spots(): { x: number; z: number; component: number; front: number; side: number }[]
  /** Case d'une position sur un rail, et côté du monde d'un côté du rail. */
  place(pos: Gen5RailPos): { x: number; z: number; side: (railSide: number) => number } | null
}

/** Sols empilés d'une case : une ligne libre l'emporte sur le bord d'une autre au même étage. */
function stackOf(samples: Sample[]): Stack {
  const sorted = [...samples].sort((a, b) => +(a.tile.blocked || a.far > NEAR) - +(b.tile.blocked || b.far > NEAR) || a.far - b.far)
  const out: Stack = []
  for (const s of sorted) if (out.every((o) => Math.abs(o.h - s.h) >= LEVEL)) out.push({ tile: s.tile.blocked || s.far <= NEAR ? s.tile : { ...s.tile, blocked: true }, h: s.h })
  return out
}

function build(f: Gen5RailLines): UnysRails {
  const found = new Map<string, Sample[]>()
  const box = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }
  for (const l of f.lines) {
    const half = l.width >> 1
    for (let front = -0.5; front <= l.length + 0.5; front += STEP)
      for (let side = -half - 0.5 + STEP / 2; side < l.width - half - 0.5; side += STEP) {
        const row = Math.max(0, Math.min(l.rows - 1, Math.round(front)))
        const raw = l.tiles[row * l.width + Math.round(side) + half]
        const { pos } = at(f, l, front, side)
        const [x, z] = [Math.floor(pos[0] / TILE), Math.floor(pos[2] / TILE)]
        const [own, bits] = [raw & 0xffff, raw >>> 16]
        const ledge = own >= LEDGE && own < LEDGE + 4
        const flags = own === SEA_FLOOR ? bits & ~WATER : ledge ? bits & ~BLOCKED : bits
        const tile: Gen5Tile = { kind: ledge ? 0 : own, flags, blocked: (flags & BLOCKED) !== 0 }
        const key = `${x},${z}`
        const s: Sample = { tile, h: pos[1], far: Math.max(Math.abs(pos[0] / TILE - x - 0.5), Math.abs(pos[2] / TILE - z - 0.5)) }
        const list = found.get(key)
        if (list) list.push(s)
        else found.set(key, [s])
        box.x0 = Math.min(box.x0, x)
        box.z0 = Math.min(box.z0, z)
        box.x1 = Math.max(box.x1, x)
        box.z1 = Math.max(box.z1, z)
      }
  }
  return {
    cells: new Map([...found].map(([k, s]) => [k, stackOf(s)])),
    box,
    spots() {
      const best = new Map<string, { x: number; z: number; component: number; front: number; side: number; far: number }>()
      f.lines.forEach((l, component) => {
        const half = l.width >> 1
        for (let front = 0; front < l.length; front++)
          for (let side = -half; side < l.width - half; side++) {
            if ((l.tiles[Math.min(l.rows - 1, front) * l.width + side + half] >>> 16) & BLOCKED) continue
            const { pos } = at(f, l, front, side)
            const [x, z] = [Math.floor(pos[0] / TILE), Math.floor(pos[2] / TILE)]
            const far = Math.max(Math.abs(pos[0] / TILE - x - 0.5), Math.abs(pos[2] / TILE - z - 0.5))
            const old = best.get(`${x},${z}`)
            if (!old || far < old.far) best.set(`${x},${z}`, { x, z, component, front, side, far })
          }
      })
      return [...best.values()].map(({ far: _far, ...s }) => s)
    },
    place(pos) {
      const l = f.lines[pos.component]
      if (!l) return null
      const { pos: p, dir } = at(f, l, pos.front, pos.side)
      return { x: Math.floor(p[0] / TILE), z: Math.floor(p[2] / TILE), side: (railSide) => WARP_SIDE[sideOf(l, dir, railSide)] }
    }
  }
}

const cache = new WeakMap<NdsRom, Map<number, UnysRails | null>>()

/** Les rails d'une zone en cases ; null si elle n'en a pas. */
export function unysRails(rom: NdsRom, zone: number): UnysRails | null {
  let zones = cache.get(rom)
  if (!zones) cache.set(rom, (zones = new Map()))
  let r = zones.get(zone)
  if (r === undefined) {
    const rail = readGen5RailZones(rom).find((z) => z.zone === zone)?.rail
    zones.set(zone, (r = rail === undefined ? null : build(readGen5RailLines(rom, rail))))
  }
  return r
}
