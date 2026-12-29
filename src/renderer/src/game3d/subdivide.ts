// Surface lissée : chaque triangle devient une pièce courbe (triangles « PN ») découpée en n x n.
// Deux pièces voisines calculent les mêmes points sur leur arête commune : aucune fente.
import { analyse, at3, cross, dot, sub, unit, type Point, type Seams, type SmoothPart } from './seams'
import type { Vec3 } from './types'

export type { SmoothPart } from './seams'

export interface SmoothResult {
  level: number
  parts: SmoothPart[]
  /** part des petits triangles retournés au premier essai (diagnostic du repli) */
  flipped: number
  /** 'none' : surface d'origine gardée, 'soft' : courbure retirée autour des zones abîmées */
  fallback: 'no' | 'soft' | 'none'
}

/** découpage choisi selon la taille du modèle */
export function levelFor(triangles: number): number {
  return triangles <= 3000 ? 4 : triangles <= 14000 ? 3 : triangles <= 30000 ? 2 : 1
}

/** point de contrôle au tiers de l'arête, côté a */
function control(a: Point, b: Point, feature: boolean): Vec3 {
  const e = sub(b.p, a.p)
  if (feature) {
    if (!a.curve || !a.along.includes(b.id)) return [a.p[0] + e[0] / 3, a.p[1] + e[1] / 3, a.p[2] + e[2] / 3]
    const sign = dot(a.curve, e) < 0 ? -1 : 1
    const l = (Math.hypot(...e) / 3) * sign
    return [a.p[0] + a.curve[0] * l, a.p[1] + a.curve[1] * l, a.p[2] + a.curve[2] * l]
  }
  let w = 0
  if (!a.sharp) {
    const l = Math.hypot(...e)
    w = Math.max(-0.4 * l, Math.min(0.4 * l, dot(e, a.shape))) * 0.85
  }
  return [0, 1, 2].map((k) => a.p[k] + (e[k] - w * a.shape[k]) / 3) as Vec3
}

interface Built {
  part: SmoothPart
  flipped: number
  total: number
  /** points des triangles abîmés */
  bad: Point[]
}

function build(m: SmoothPart, points: Point[], seams: Seams, n: number): Built {
  const source: { id: number[]; weight: number[] }[] = []
  const positions: number[] = []
  const indices: number[] = []
  const shared = new Map<string, number>()
  const bad: Point[] = []
  let flipped = 0, total = 0
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const id = [m.indices[t], m.indices[t + 1], m.indices[t + 2]]
    const pt = id.map((i) => points[i])
    const p = pt.map((q) => q.p)
    const b = [[0, 1], [1, 0], [1, 2], [2, 1], [2, 0], [0, 2]].map(([i, j]) => control(pt[i], pt[j], seams.edge(pt[i].id, pt[j].id)?.feature ?? false))
    const centre = [0, 1, 2].map((k) => {
      const e = (b[0][k] + b[1][k] + b[2][k] + b[3][k] + b[4][k] + b[5][k]) / 6
      return e + (e - (p[0][k] + p[1][k] + p[2][k]) / 3) / 2
    })
    const grid: number[][] = []
    for (let i = 0; i <= n; i++) {
      grid[i] = []
      for (let j = 0; j <= n - i; j++) {
        const h = n - i - j
        // clé commune : coin = sommet d'origine, arête = les deux sommets et la position dessus
        let key: string | null = null
        if (i === 0 && j === 0) key = `${id[0]}`
        else if (i === n) key = `${id[1]}`
        else if (j === n) key = `${id[2]}`
        else if (i === 0 || j === 0 || h === 0) {
          const [a, c, k] = j === 0 ? [id[0], id[1], i] : i === 0 ? [id[0], id[2], j] : [id[1], id[2], j]
          key = a < c ? `${a}_${c}_${k}` : `${c}_${a}_${n - k}`
        }
        const known = key === null ? undefined : shared.get(key)
        if (known !== undefined) {
          grid[i][j] = known
          continue
        }
        const v = i / n, w = j / n, u = 1 - v - w
        const at = source.length
        for (let k = 0; k < 3; k++)
          positions.push(
            p[0][k] * u ** 3 + p[1][k] * v ** 3 + p[2][k] * w ** 3 +
              3 * (b[0][k] * u * u * v + b[1][k] * u * v * v + b[2][k] * v * v * w + b[3][k] * v * w * w + b[4][k] * w * w * u + b[5][k] * w * u * u) +
              6 * centre[k] * u * v * w
          )
        source.push({ id, weight: [u, v, w] })
        grid[i][j] = at
        if (key !== null) shared.set(key, at)
      }
    }
    const face = cross(sub(p[1], p[0]), sub(p[2], p[0]))
    let damaged = false
    const tri = (a: number, c: number, d: number): void => {
      indices.push(a, c, d)
      total++
      const pa = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]] as Vec3
      const pc = [positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]] as Vec3
      const pd = [positions[d * 3], positions[d * 3 + 1], positions[d * 3 + 2]] as Vec3
      const small = cross(sub(pc, pa), sub(pd, pa))
      if (dot(unit(small), unit(face)) < -0.1) {
        flipped++
        damaged = true
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n - i; j++) {
        tri(grid[i][j], grid[i + 1][j], grid[i][j + 1])
        if (j < n - i - 1) tri(grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
      }
    if (damaged) bad.push(...pt)
  }

  const count = source.length
  const mix = (a: Float32Array | null, width: number): Float32Array | null => {
    if (!a) return null
    const out = new Float32Array(count * width)
    source.forEach((s, v) => {
      for (let k = 0; k < width; k++) out[v * width + k] = s.weight[0] * a[s.id[0] * width + k] + s.weight[1] * a[s.id[1] * width + k] + s.weight[2] * a[s.id[2] * width + k]
    })
    return out
  }
  const boneIndices = new Uint8Array(count * 4)
  const boneWeights = new Float32Array(count * 4)
  source.forEach((s, v) => {
    const weights = new Map<number, number>()
    for (let q = 0; q < 3; q++)
      for (let z = 0; z < 4; z++) {
        const x = m.boneWeights[s.id[q] * 4 + z] * s.weight[q]
        if (x > 0) weights.set(m.boneIndices[s.id[q] * 4 + z], (weights.get(m.boneIndices[s.id[q] * 4 + z]) ?? 0) + x)
      }
    const top = [...weights].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4)
    const sum = top.reduce((x, y) => x + y[1], 0) || 1
    top.forEach(([bone, weight], z) => {
      boneIndices[v * 4 + z] = bone
      boneWeights[v * 4 + z] = weight / sum
    })
  })
  const part: SmoothPart = {
    positions: new Float32Array(positions),
    normals: mix(m.normals, 3),
    tangents: mix(m.tangents, 4),
    colors: mix(m.colors, 4),
    uv: mix(m.uv, 2),
    boneIndices,
    boneWeights,
    indices: new Uint32Array(indices)
  }
  return { part, flipped, total, bad }
}

export function smooth(parts: SmoothPart[], level?: number): SmoothResult {
  const triangles = parts.reduce((s, m) => s + m.indices.length / 3, 0)
  const n = level ?? levelFor(triangles)
  if (n <= 1) return { level: 1, parts, flipped: 0, fallback: 'none' }
  const seams = analyse(parts)
  const run = (): { built: Built[]; ratio: number } => {
    const built = parts.map((m, k) => build(m, seams.points[k], seams, n))
    const total = built.reduce((s, b) => s + b.total, 0) || 1
    return { built, ratio: built.reduce((s, b) => s + b.flipped, 0) / total }
  }
  let { built, ratio } = run()
  const flipped = ratio
  let fallback: SmoothResult['fallback'] = 'no'
  if (ratio > 0.002) {
    fallback = 'soft'
    for (const b of built)
      for (const point of b.bad) {
        point.sharp = true
        point.curve = null
      }
    ;({ built, ratio } = run())
  }
  if (ratio > 0.02) return { level: 1, parts, flipped, fallback: 'none' }
  return { level: n, parts: built.map((b) => b.part), flipped, fallback }
}

/** normale d'une face, pour les essais */
export function faceNormal(m: SmoothPart, t: number): Vec3 {
  const [a, b, c] = [m.indices[t * 3], m.indices[t * 3 + 1], m.indices[t * 3 + 2]].map((i) => at3(m.positions, i))
  return unit(cross(sub(b, a), sub(c, a)))
}
