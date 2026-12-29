// Analyse d'un maillage avant lissage, toutes pièces confondues : normales de forme aux coutures,
// sommets vifs (pointes, plis), et courbes des bords (ailes, membranes) à arrondir.
import type { Vec3 } from './types'

export interface SmoothPart {
  positions: Float32Array
  normals: Float32Array | null
  tangents: Float32Array | null
  colors: Float32Array | null
  uv: Float32Array | null
  /** 4 par sommet */
  boneIndices: Uint8Array
  boneWeights: Float32Array
  indices: Uint16Array | Uint32Array
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const at3 = (a: Float32Array, i: number): Vec3 => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]

export interface Point {
  id: number
  p: Vec3
  /** normale commune à tous les sommets de cette position */
  shape: Vec3
  /** pointe ou pli : pas de courbure tirée des normales */
  sharp: boolean
  /** direction de la courbe de bord qui passe par ce point, null : coin ou hors bord */
  curve: Vec3 | null
  /** les deux voisins que cette courbe relie */
  along: number[]
}

export interface Edge {
  /** bord de membrane ou arête vive : suit la courbe des bords */
  feature: boolean
}

export interface Seams {
  /** point d'une position de chaque pièce : points[pièce][sommet] */
  points: Point[][]
  edge(a: number, b: number): Edge | undefined
}

export function analyse(parts: SmoothPart[]): Seams {
  let lo = Infinity, hi = -Infinity
  for (const m of parts)
    for (const v of m.positions) {
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
  const step = Math.max(1e-6, (hi - lo) / 20000)
  const byKey = new Map<string, Point>()
  const all: Point[] = []
  const normals: Vec3[][] = []
  const faces: Vec3[][] = []
  const points = parts.map((m) =>
    Array.from({ length: m.positions.length / 3 }, (_, i) => {
      const p = at3(m.positions, i)
      const key = `${Math.round(p[0] / step)},${Math.round(p[1] / step)},${Math.round(p[2] / step)}`
      let point = byKey.get(key)
      if (!point) {
        point = { id: all.length, p, shape: [0, 0, 1], sharp: false, curve: null, along: [] }
        byKey.set(key, point)
        all.push(point)
        normals.push([])
        faces.push([])
      }
      return point
    })
  )
  const size = all.length
  const edgeKey = (a: number, b: number): number => (a < b ? a * size + b : b * size + a)
  /** pour chaque arête : direction vers le sommet opposé, perpendiculaire à l'arête, de chaque face */
  const sides = new Map<number, { a: number; b: number; d: Vec3[] }>()
  parts.forEach((m, k) => {
    for (let t = 0; t + 2 < m.indices.length; t += 3) {
      const id = [m.indices[t], m.indices[t + 1], m.indices[t + 2]]
      const pt = id.map((i) => points[k][i])
      const n = id.map((i): Vec3 => (m.normals ? at3(m.normals, i) : [0, 0, 0]))
      let f = unit(cross(sub(pt[1].p, pt[0].p), sub(pt[2].p, pt[0].p)))
      if (dot(f, [n[0][0] + n[1][0] + n[2][0], n[0][1] + n[1][1] + n[2][1], n[0][2] + n[1][2] + n[2][2]]) < 0) f = [-f[0], -f[1], -f[2]]
      for (let c = 0; c < 3; c++) {
        const i = pt[c].id
        if (m.normals && !normals[i].some((q) => dot(q, n[c]) > 0.995)) normals[i].push(n[c])
        faces[i].push(f)
        const a = pt[c], b = pt[(c + 1) % 3], o = pt[(c + 2) % 3]
        if (a === b) continue
        const e = unit(sub(b.p, a.p))
        const w = sub(o.p, a.p)
        const along = dot(w, e)
        const d = unit([w[0] - e[0] * along, w[1] - e[1] * along, w[2] - e[2] * along])
        const key = edgeKey(a.id, b.id)
        let s = sides.get(key)
        if (!s) sides.set(key, (s = { a: a.id, b: b.id, d: [] }))
        s.d.push(d)
      }
    }
  })
  for (const point of all) {
    const list = normals[point.id]
    const sum = list.reduce<Vec3>((a, n) => [a[0] + n[0], a[1] + n[1], a[2] + n[2]], [0, 0, 0])
    point.shape = unit(sum)
    point.sharp = !list.length || Math.hypot(...sum) / list.length < 0.6 || faces[point.id].some((f) => dot(f, point.shape) < 0.42)
  }
  const edges = new Map<number, Edge>()
  const neighbours = new Map<number, Set<number>>()
  for (const [key, s] of sides) {
    let min = 1, opposite = -1
    for (let i = 0; i < s.d.length; i++)
      for (let j = i + 1; j < s.d.length; j++) {
        const c = dot(s.d[i], s.d[j])
        min = Math.min(min, c)
        opposite = Math.max(opposite, -c)
      }
    // toutes les faces du même côté : bord ; aucune paire à moins de 75 degrés du plat : arête vive
    const border = s.d.length === 1 || min > 0.5
    const feature = border || opposite < 0.25
    edges.set(key, { feature })
    if (!feature) continue
    for (const [v, w] of [[s.a, s.b], [s.b, s.a]]) {
      let set = neighbours.get(v)
      if (!set) neighbours.set(v, (set = new Set()))
      set.add(w)
    }
  }
  for (const [v, set] of neighbours) {
    if (set.size < 2 || set.size > 5) continue
    // la paire de bords la plus alignée ; virage de moins de 65 degrés (40 à un croisement) : la courbe passe en
    // douceur, sinon c'est un coin voulu
    const ids = [...set]
    let best = set.size === 2 ? -0.42 : -0.76
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = all[ids[i]].p, b = all[ids[j]].p
        const turn = dot(unit(sub(a, all[v].p)), unit(sub(b, all[v].p)))
        if (turn < best) {
          best = turn
          all[v].curve = unit(sub(a, b))
          all[v].along = [ids[i], ids[j]]
        }
      }
  }
  return { points, edge: (a, b) => edges.get(edgeKey(a, b)) }
}
