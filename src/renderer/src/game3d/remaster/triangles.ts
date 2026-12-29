// Lecture des textures et des triangles de la ROM, commune aux semis. Calcul pur.

export interface Image { width: number; height: number; rgba: Uint8Array }
/** ce qu'un morceau de décor donne aux semis */
export interface SowMesh { positions: Float32Array; uvs: (Float32Array | null)[]; colors: Float32Array | null; indices: Uint16Array | Uint32Array; vertexCount: number }
export interface Morceau { sub: SowMesh; image: Image; nom: string }

export const frac = (v: number): number => v - Math.floor(v)
/** texel de la ROM au point (u, v) : répété en u, borné en v */
export function texel(im: Image, u: number, v: number, borne = true): [number, number, number, number] {
  const x = Math.min(im.width - 1, Math.floor(frac(u) * im.width))
  const y = Math.min(im.height - 1, Math.floor((borne ? Math.max(0, Math.min(0.999, v)) : frac(v)) * im.height))
  const i = (y * im.width + x) * 4
  return [im.rgba[i] / 255, im.rgba[i + 1] / 255, im.rgba[i + 2] / 255, im.rgba[i + 3] / 255]
}

export interface Tri { p: number[][]; t: number[][]; c: number[][]; n: number[]; aire: number; aireUv: number }
export function triangles(sub: SowMesh): Tri[] {
  const out: Tri[] = []
  const P = sub.positions, T = sub.uvs[0]!, C = sub.colors
  for (let i = 0; i < sub.indices.length; i += 3) {
    const v = [sub.indices[i], sub.indices[i + 1], sub.indices[i + 2]]
    const p = v.map((k: number) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]])
    const t = v.map((k: number) => [T[k * 2], T[k * 2 + 1]])
    const c = v.map((k: number) => (C ? [C[k * 4], C[k * 4 + 1], C[k * 4 + 2], C[k * 4 + 3]] : [1, 1, 1, 1]))
    const a = [0, 1, 2].map((k) => p[1][k] - p[0][k]), b = [0, 1, 2].map((k) => p[2][k] - p[0][k])
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const l = Math.hypot(n[0], n[1], n[2])
    if (l < 1e-6) continue
    n = n.map((x) => x / l)
    // toujours tournée vers l'intérieur de l'arène, d'où l'on regarde
    if (n[0] * p[0][0] + n[2] * p[0][2] > 0) n = n.map((x) => -x)
    const aireUv = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2
    out.push({ p, t, c, n, aire: l / 2, aireUv })
  }
  return out
}

export const melange = (l: number[][], a: number, b: number): number[] => l[0].map((x, k) => x + (l[1][k] - x) * a + (l[2][k] - x) * b)
