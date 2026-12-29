// Ce qui se voit autour du corps : flammes, gaz et vapeur, halo des parties qui brillent, arcs électriques.
import { transform } from '../../math3d'
import type { Piece } from '../../mon'
import { centroid } from '../../monData'
import type { FrameInput, Renderer } from '../../renderer'
import type { SubMesh } from '../../../../../shared/n3ds/types'
import type { Vec3 } from '../../types'
import { eclairs, lueur, vapeur } from './effects'
import { flamme, gaz } from './flames'
import type { SkinMon } from './skin'

/** numéro d'espèce : couleur de sa lampe */
const GLOW: Record<number, number[]> = { 170: [1, 0.8, 0.3], 171: [1, 0.8, 0.3], 179: [1, 0.5, 0.12], 180: [0.3, 0.62, 1], 181: [1, 0.22, 0.2], 313: [1, 0.62, 0.2], 607: [0.62, 0.38, 1], 608: [0.55, 0.42, 1], 609: [0.55, 0.42, 1], 646: [0.45, 0.75, 1], 796: [0.26, 0.36, 0.5] }

const at = (s: SubMesh, v: number): number[] => [s.positions[v * 3], s.positions[v * 3 + 1], s.positions[v * 3 + 2]]
const dist = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const world = (mon: SkinMon, p: number[]): Vec3 => transform(mon.matrix, p as Vec3).slice(0, 3) as Vec3

/** numéro du morceau séparé auquel appartient chaque sommet */
function islands(s: SubMesh, height: number): number[] {
  const id = new Map<string, number>()
  const parent: number[] = []
  const of: number[] = []
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let v = 0; v < s.vertexCount; v++) {
    const k = at(s, v).map((c) => Math.round((c / height) * 1500)).join()
    let i = id.get(k)
    if (i === undefined) {
      i = parent.length
      id.set(k, i)
      parent.push(i)
    }
    of.push(i)
  }
  for (let t = 0; t < s.indices.length; t += 3)
    for (const j of [1, 2]) {
      const a = of[s.indices[t]]
      const b = of[s.indices[t + j]]
      if (a !== undefined && b !== undefined) parent[root(a)] = root(b)
    }
  return of.map(root)
}

interface Lamp {
  piece: Piece
  group: number[]
  count: number
}

export function aura(mon: SkinMon, f: FrameInput): void {
  const gl = mon.gl
  const e = mon.subject.__num ?? 0
  const sc = mon.place.scale
  const lamps = mon.pieces.filter((p) => !p.feather && mon.extra(p.material)?.type === 'lampe' && !mon.animator.hidden(p.mesh))
  if (lamps.length) {
    // une lampe par boule séparée
    const all = (mon.memo.lamps ??= lamps.map((piece): Lamp => {
      const roots = islands(piece.sub, mon.bounds.height)
      const order = new Map<number, number>()
      const group = roots.map((r) => order.get(r) ?? (order.set(r, order.size), order.size - 1))
      return { piece, group, count: order.size }
    })) as Lamp[]
    const done: number[][] = []
    for (const o of all) {
      const box = Array.from({ length: o.count }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, 0])
      let i = 0
      centroid(o.piece.sub, mon.animator.skin, 1, (x, y, z) => {
        const b = box[o.group[i++]]
        if (!b) return
        ;[x, y, z].forEach((v, q) => {
          b[q] = Math.min(b[q], v)
          b[q + 3] = Math.max(b[q + 3], v)
        })
        b[6]++
      })
      for (const b of box) {
        if (b[6] < 24) continue
        const c = [0, 1, 2].map((q) => (b[q] + b[q + 3]) / 2)
        const r = (b[3] - b[0] + b[4] - b[1] + b[5] - b[2]) / (e === 796 ? 9 : 6)
        if (done.some((q) => dist(q, c) < r)) continue
        done.push(c)
        lueur(gl, f, world(mon, c), r * sc, GLOW[e] ?? [1, 0.8, 0.5])
      }
    }
  }
  if (e !== 145) return
  const points: number[][] = []
  for (const p of mon.pieces)
    if (!p.feather && p.material.lit && p.material.pass === 'opaque' && !/eye/i.test(p.material.name)) centroid(p.sub, mon.animator.skin, 9, (x, y, z) => void points.push(world(mon, [x, y, z])))
  if (points.length > 20) eclairs(gl, f, points, world(mon, mon.bounds.center), mon.bounds.height * sc, 9)
}

interface Source {
  piece: Piece
  foot: Set<number>
  n: number
  h: number
  base: number[]
}

/** un foyer par morceau de flamme séparé (gueule, queue, ailes…) */
function sources(mon: SkinMon, flames: Piece[]): Source[] {
  const bodies = mon.pieces.filter((p) => p.material.pass === 'opaque').map((p) => p.sub)
  const height = mon.bounds.height
  const all: Source[] = []
  for (const piece of flames) {
    const s = piece.sub
    const groups = new Map<number, number[]>()
    islands(s, height).forEach((r, v) => (groups.get(r) ?? (groups.set(r, []), groups.get(r)!)).push(v))
    for (const vs of groups.values()) {
      if (vs.length < 8) continue
      const pts = vs.map((v) => at(s, v))
      const d = pts.map((q) => {
        let m = 1e9
        for (const c of bodies) for (let v = 0; v < c.vertexCount; v++) m = Math.min(m, dist(q, at(c, v)))
        return m
      })
      const foot = d.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]).slice(0, 8).map((x) => x[1])
      const base = [0, 1, 2].map((k) => foot.reduce((t, i) => t + pts[i][k], 0) / foot.length)
      all.push({ piece, foot: new Set(foot.map((i) => vs[i])), n: foot.length, h: Math.max(...pts.map((q) => dist(q, base))), base })
    }
  }
  // cœur et contour d'une même flamme : on garde le plus grand
  all.sort((a, b) => b.h - a.h)
  const kept: Source[] = []
  for (const x of all) if (x.h > height * 0.04 && !kept.some((y) => dist(x.base, y.base) < y.h * 0.45)) kept.push(x)
  return kept.slice(0, 8)
}

export function fire(mon: SkinMon, f: FrameInput, r: Renderer): void {
  const gl = r.gl
  const flames = mon.pieces.filter((p) => p.material.pass === 'mask' && !p.material.lit && !mon.animator.hidden(p.mesh))
  if (!flames.length) return
  const e = mon.subject.__num ?? 0
  const sc = mon.place.scale
  if (mon.type === 'spectre') {
    // gaz autour de la boule : centre et rayon du corps, couleurs de la ROM
    const body = mon.pieces.find((p) => /^Body/.test(p.material.name))
    if (!body) return
    const lo = [1e9, 1e9, 1e9]
    const hi = [-1e9, -1e9, -1e9]
    centroid(body.sub, mon.animator.skin, 1, (x, y, z) => {
      ;[x, y, z].forEach((v, i) => {
        lo[i] = Math.min(lo[i], v)
        hi[i] = Math.max(hi[i], v)
      })
    })
    const radius = (mon.memo.ball ??= lo.reduce((t, v, i) => t + (hi[i] - v) / 6, 0)) as number
    const centre = world(mon, lo.map((v, i) => (v + hi[i]) / 2))
    const zero = world(mon, [0, 0, 0])
    gaz(gl, f, centre, radius * sc, [0.42, 0.24, 0.62], world(mon, [0, 0, 1000]).map((x, i) => x - zero[i]))
    return
  }
  const found = (mon.memo.fires ??= sources(mon, flames)) as Source[]
  const light = (c: number[]): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
  found.forEach((o, rank) => {
    let hot = [1, 0.8, 0]
    let cold = [1, 0.2, 0.1]
    let i = 0
    const pos = [0, 0, 0]
    const own = o.piece.material
    const twin = mon.pieces.find((x) => x.material.pass === 'masked' && x.material.name === own.name.replace('Core', 'Sten'))
    const k = twin && twin.material.colors[12] < twin.material.colors[14] ? twin.material.colors : own.colors
    const c1 = [k[12], k[13], k[14]]
    const c2 = [k[16], k[17], k[18]]
    centroid(o.piece.sub, mon.animator.skin, 1, (x, y, z) => {
      if (!o.foot.has(i++)) return
      pos[0] += x / o.n
      pos[1] += y / o.n
      pos[2] += z / o.n
    })
    if (light(c1) && light(c2)) [hot, cold] = light(c1) > light(c2) ? [c1, c2] : [c2, c1]
    const b = world(mon, pos)
    const tall = mon.bounds.height * sc
    if (e === 324) {
      if (rank === 0) for (const g of [0, 0.5]) vapeur(gl, f, [b[0], b[1] - tall * 0.15, b[2]], [0.1, 0.99, 0], tall * 0.75, [0.86, 0.84, 0.82], g)
    } else if (e === 109 || e === 110) {
      const c0 = world(mon, mon.bounds.center)
      const d = [0, 1, 2].map((q) => b[q] - c0[q])
      const n = Math.hypot(...d) || 1
      vapeur(gl, f, b, d.map((x) => x / n), o.h * 1.25 * sc, [0.62, 0.6, 0.4], (rank * 0.37) % 1)
    } else flamme(gl, f, b, o.h * 0.88 * sc, o.h * 0.3 * sc, hot, cold)
  })
}
