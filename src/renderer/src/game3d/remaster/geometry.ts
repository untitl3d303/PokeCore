// Maillages de la ROM préparés pour l'éclairage : normales adoucies, rochers redécoupés et bosselés. Calcul pur.
import type { SubMesh } from '../../../../shared/n3ds/types'
import { hasard } from './noise'
import { texel, type Image } from './triangles'

/** un maillage redécoupé peut dépasser 65535 sommets */
export type Shaped = Omit<SubMesh, 'indices'> & { indices: Uint16Array | Uint32Array }

/** normales par sommet : adoucies entre faces proches, franches aux angles ; les sommets partagés restent partagés */
export function normales(sub: Pick<Shaped, 'positions' | 'indices'>): Float32Array {
  const P = sub.positions, I = sub.indices, n = P.length / 3
  const cle = (k: number): string => `${Math.round(P[k * 3] * 2)},${Math.round(P[k * 3 + 1] * 2)},${Math.round(P[k * 3 + 2] * 2)}`
  const faces: number[][] = [], autour = new Map<string, number[]>(), propre = new Float32Array(n * 3)
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const q = faces.push(f) - 1
    for (const k of [I[i], I[i + 1], I[i + 2]]) { const c2 = cle(k); (autour.get(c2) ?? autour.set(c2, []).get(c2)!).push(q); for (let j = 0; j < 3; j++) propre[k * 3 + j] += f[j] }
  }
  const out = new Float32Array(n * 3)
  for (let k = 0; k < n; k++) {
    const o = [propre[k * 3], propre[k * 3 + 1], propre[k * 3 + 2]], lo = Math.hypot(...o) || 1, s = [0, 0, 0]
    for (const q of autour.get(cle(k)) ?? []) { const f = faces[q], l = Math.hypot(...f) || 1; let d = (f[0] * o[0] + f[1] * o[1] + f[2] * o[2]) / (l * lo); const g = d < 0 ? -1 : 1; d = Math.abs(d); if (d > 0.7) for (let j = 0; j < 3; j++) s[j] += f[j] * g }
    const l = Math.hypot(...s) || 1
    for (let j = 0; j < 3; j++) out[k * 3 + j] = s[j] / l
  }
  return out
}

/** morceau redécoupé en petits triangles puis bosselé ; tous les attributs de la ROM suivent */
export function bosseler(sub: SubMesh, image: Image | undefined, budget: number, force: number): Shaped {
  const P = sub.positions, I = sub.indices, nor = normales(sub), T = I.length / 3
  let aire = 0
  const aires: number[] = []
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; aires.push(s); aire += s }
  // une seule découpe pour tout le morceau : les bords communs restent jointifs
  const coupe = Math.max(1, Math.min(14, Math.floor(Math.sqrt(Math.min(budget / T, aire / T / 130)))))
  const canaux: [Float32Array | null, number][] = [[P, 3], [nor, 3], [sub.colors, 4], [sub.uvs[0], 2], [sub.uvs[1] ?? null, 2], [sub.uvs[2] ?? null, 2]]
  const out: number[][] = canaux.map(() => [])
  const idx: number[] = []
  let n = 0
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]], rang = (a: number, b: number): number => n + (a * (2 * coupe + 3 - a)) / 2 + b
    for (let a = 0; a <= coupe; a++) for (let b = 0; b <= coupe - a; b++) {
      const w = [1 - (a + b) / coupe, a / coupe, b / coupe]
      canaux.forEach(([d, t], q) => { if (d) for (let k = 0; k < t; k++) out[q].push(d[v[0] * t + k] * w[0] + d[v[1] * t + k] * w[1] + d[v[2] * t + k] * w[2]) })
    }
    for (let a = 0; a < coupe; a++) for (let b = 0; b < coupe - a; b++) { idx.push(rang(a, b), rang(a + 1, b), rang(a, b + 1)); if (a + b < coupe - 1) idx.push(rang(a + 1, b), rang(a + 1, b + 1), rang(a, b + 1)) }
    n += ((coupe + 1) * (coupe + 2)) / 2
  }
  const alea = hasard(5), grille = Float32Array.from({ length: 4096 }, alea)
  const g = (x: number, y: number, z: number): number => grille[((x * 73) ^ (y * 179) ^ (z * 283)) & 4095]
  const bruit = (x: number, y: number, z: number): number => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number): number => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), m = (a: number, b: number, t: number): number => a + (b - a) * t
    return m(m(m(g(i, j, k), g(i + 1, j, k), u), m(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), m(m(g(i, j, k + 1), g(i + 1, j, k + 1), u), m(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w)
  }
  const pos = new Float32Array(out[0]), N = out[1]
  if (force > 0) {
    // direction commune aux points confondus : la surface ne se fend pas
    const cle = (i: number): string => `${Math.round(pos[i])},${Math.round(pos[i + 1])},${Math.round(pos[i + 2])}`
    const somme = new Map<string, number[]>()
    for (let i = 0; i < pos.length; i += 3) { const c = cle(i), s = somme.get(c); if (s) { const d = s[0] * N[i] + s[1] * N[i + 1] + s[2] * N[i + 2] < 0 ? -1 : 1; s[0] += N[i] * d; s[1] += N[i + 1] * d; s[2] += N[i + 2] * d } else somme.set(c, [N[i], N[i + 1], N[i + 2]]) }
    const av = new Float32Array(pos)
    for (let i = 0, t = 0; i < pos.length; i += 3, t += 2) {
      let s = somme.get(`${Math.round(av[i])},${Math.round(av[i + 1])},${Math.round(av[i + 2])}`)!
      if (s[0] * av[i] + s[2] * av[i + 2] > 0) s = s.map((x) => -x)
      const l = Math.hypot(s[0], s[1], s[2]) || 1, x = av[i], y = av[i + 1], z = av[i + 2]
      let pierre = 1
      if (image) { const c = texel(image, out[3][t], out[3][t + 1], false); pierre = c[1] > c[0] * 1.05 && c[1] > c[2] * 0.95 ? 0.15 : c[3] < 0.5 ? 0 : 1 }
      const f = bruit(x / 70, y / 45, z / 70) * 0.62 + bruit(x / 26, y / 19, z / 26) * 0.28 + bruit(x / 10, y / 8, z / 10) * 0.1
      const d = (f - 0.42) * force * pierre * Math.min(1, Math.max(0, y) / 14)
      for (let k = 0; k < 3; k++) pos[i + k] = av[i + k] + (s[k] / l) * d
    }
  }
  const m = pos.length / 3
  const r: Shaped = { material: sub.material, positions: pos, colors: out[2].length ? new Float32Array(out[2]) : null, uvs: [new Float32Array(out[3]), out[4].length ? new Float32Array(out[4]) : null, out[5].length ? new Float32Array(out[5]) : null], indices: new Uint32Array(idx), vertexCount: m, bones: sub.bones, tangents: null, normals: null, boneIndices: new Uint8Array(m * 4), boneWeights: new Float32Array(m * 4) }
  for (let i = 0; i < m; i++) { r.boneIndices.set(sub.boneIndices.subarray(0, 4), i * 4); r.boneWeights.set(sub.boneWeights.subarray(0, 4), i * 4) }
  r.normals = force > 0 ? normales(r) : new Float32Array(N)
  return r
}
