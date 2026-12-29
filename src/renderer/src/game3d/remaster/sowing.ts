// Touffes, semis réguliers, carte du plateau de prairie et coordonnées de son sol. Calcul pur.
import { hasard } from './noise'
import { melange, texel, triangles, type Image, type Morceau, type SowMesh } from './triangles'

/** grandes touffes là où la ROM a ses cartes d'herbe. Par instance : x, z, hauteur, tirage */
export function touffesDesCartes(morceaux: Morceau[], budget: number): Float32Array {
  const alea = hasard(47)
  const out: number[] = []
  const tris = morceaux.flatMap((m) => triangles(m.sub))
  const total = tris.reduce((s, t) => s + t.aire, 0) || 1
  for (const tr of tris) {
    const combien = Math.round((tr.aire / total) * budget)
    const haut = Math.max(tr.p[0][1], tr.p[1][1], tr.p[2][1])
    for (let i = 0; i < combien; i++) {
      let a = alea(), b = alea()
      if (a + b > 1) { a = 1 - a; b = 1 - b }
      const p = melange(tr.p, a, b)
      out.push(p[0] + (alea() - 0.5) * 16, p[2] + (alea() - 0.5) * 16, haut * (0.28 + alea() * 0.34), alea())
    }
  }
  return new Float32Array(out)
}

/** semis régulier mais désordonné sur le plateau. Par instance : x, z, échelle, tirage */
export function semisSol(rayon0: number, rayon1: number, pas: number, graine: number): Float32Array {
  const alea = hasard(graine)
  const out: number[] = []
  for (let z = -rayon1; z < rayon1; z += pas)
    for (let x = -rayon1; x < rayon1; x += pas) {
      const px = x + alea() * pas, pz = z + alea() * pas, r = Math.hypot(px, pz)
      if (r < rayon0 || r >= rayon1) continue
      out.push(px, pz, 0.7 + alea() * 0.6, alea())
    }
  return new Float32Array(out)
}

/** maillage de rochers : triangles redécoupés puis bosselés (les parties vertes, herbe du dessus, restent en place) */
export function rocher(sub: SowMesh, image: Image, coupe: number): { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array } {
  const alea = hasard(5)
  const grille = Float32Array.from({ length: 4096 }, alea)
  const g = (x: number, y: number, z: number): number => grille[((x * 73) ^ (y * 179) ^ (z * 283)) & 4095]
  const bruit = (x: number, y: number, z: number): number => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number): number => t * t * (3 - 2 * t)
    const u = s(x - i), v = s(y - j), w = s(z - k), mix = (a: number, b: number, t: number): number => a + (b - a) * t
    return mix(mix(mix(g(i, j, k), g(i + 1, j, k), u), mix(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), mix(mix(g(i, j, k + 1), g(i + 1, j, k + 1), u), mix(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w)
  }
  const pos: number[] = [], uv: number[] = [], col: number[] = [], dir: number[] = []
  for (const tr of triangles(sub)) {
    const point = (i: number, j: number): void => {
      const a = i / coupe, b = j / coupe
      pos.push(...melange(tr.p, a, b)); uv.push(...melange(tr.t, a, b)); col.push(...melange(tr.c, a, b)); dir.push(...tr.n)
    }
    for (let i = 0; i < coupe; i++)
      for (let j = 0; j < coupe - i; j++) {
        point(i, j); point(i + 1, j); point(i, j + 1)
        if (i + j < coupe - 1) { point(i + 1, j); point(i + 1, j + 1); point(i, j + 1) }
      }
  }
  // direction commune aux points confondus, pour que la surface ne se fende pas
  const cle = (i: number): string => `${Math.round(pos[i])},${Math.round(pos[i + 1])},${Math.round(pos[i + 2])}`
  const somme = new Map<string, number[]>()
  for (let i = 0; i < pos.length; i += 3) {
    const s = somme.get(cle(i)) ?? [0, 0, 0]
    s[0] += dir[i]; s[1] += dir[i + 1]; s[2] += dir[i + 2]
    somme.set(cle(i), s)
  }
  const out = new Float32Array(pos)
  for (let i = 0, v = 0; i < pos.length; i += 3, v += 2) {
    const s = somme.get(cle(i))!, l = Math.hypot(s[0], s[1], s[2]) || 1
    const [r, gr] = texel(image, uv[v], uv[v + 1])
    const pierre = gr > r * 1.05 ? 0 : 1
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]
    const f = bruit(x / 70, y / 45, z / 70) * 0.62 + bruit(x / 26, y / 19, z / 26) * 0.28 + bruit(x / 10, y / 8, z / 10) * 0.1
    const d = (f - 0.42) * 62 * pierre * Math.min(1, y / 14)
    for (let k = 0; k < 3; k++) out[i + k] = pos[i + k] + (s[k] / l) * d
  }
  const nor = new Float32Array(out.length)
  const acc = new Map<string, number[]>()
  for (let i = 0; i < out.length; i += 9) {
    const a = [0, 1, 2].map((k) => out[i + 3 + k] - out[i + k]), b = [0, 1, 2].map((k) => out[i + 6 + k] - out[i + k])
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    if (n[0] * dir[i] + n[1] * dir[i + 1] + n[2] * dir[i + 2] < 0) n = n.map((x) => -x)
    for (let q = 0; q < 9; q += 3) {
      const s = acc.get(cle(i + q)) ?? [0, 0, 0]
      s[0] += n[0]; s[1] += n[1]; s[2] += n[2]
      acc.set(cle(i + q), s)
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const s = acc.get(cle(i))!, l = Math.hypot(s[0], s[1], s[2]) || 1
    nor[i] = s[0] / l; nor[i + 1] = s[1] / l; nor[i + 2] = s[2] / l
  }
  return { pos: out, nor, uv: new Float32Array(uv), col: new Float32Array(col) }
}

/** carte de contrôle du plateau : couleur de sommet (rvb) et part d'herbe (alpha) des deux disques de sol de la ROM */
export function controle(subs: SowMesh[], taille: number, demi: number): Uint8Array {
  const out = new Uint8Array(taille * taille * 4)
  for (let i = 0; i < taille * taille; i++) out.set([250, 248, 250, 255], i * 4)
  subs.forEach((sub, rang) => {
    for (const tr of triangles(sub)) {
      const q = tr.p.map((p) => [((p[0] + demi) / (2 * demi)) * taille, ((p[2] + demi) / (2 * demi)) * taille])
      const det = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1])
      if (!det) continue
      const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(q[0][k], q[1][k], q[2][k]))))
      const hi = [0, 1].map((k) => Math.min(taille - 1, Math.ceil(Math.max(q[0][k], q[1][k], q[2][k]))))
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
          const l0 = ((q[1][1] - q[2][1]) * (x + 0.5 - q[2][0]) + (q[2][0] - q[1][0]) * (y + 0.5 - q[2][1])) / det
          const l1 = ((q[2][1] - q[0][1]) * (x + 0.5 - q[2][0]) + (q[0][0] - q[2][0]) * (y + 0.5 - q[2][1])) / det
          const l2 = 1 - l0 - l1
          if (l0 < -0.001 || l1 < -0.001 || l2 < -0.001) continue
          const i = (y * taille + x) * 4
          for (let k = 0; k < 3; k++) out[i + k] = Math.round((tr.c[0][k] * l0 + tr.c[1][k] * l1 + tr.c[2][k] * l2) * 255)
          // le premier disque (herbe pleine) ne porte que sa couleur
          if (rang) out[i + 3] = Math.round((tr.c[0][3] * l0 + tr.c[1][3] * l1 + tr.c[2][3] * l2) * 255)
        }
    }
  })
  return out
}

/** coordonnées de texture d'un sol plat en fonction de x, z : u = a.x + b.z + c (moindres carrés) */
export function affine(sub: SowMesh): { u: number[]; v: number[] } {
  const fit = (k: number): number[] => {
    const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
    for (let i = 0; i < sub.vertexCount; i++) {
      const l = [sub.positions[i * 3], sub.positions[i * 3 + 2], 1], y = sub.uvs[0]![i * 2 + k]
      for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) M[r][c] += l[r] * l[c]; M[r][3] += l[r] * y }
    }
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++) {
        if (r === c) continue
        const f = M[r][c] / M[c][c]
        for (let q = c; q < 4; q++) M[r][q] -= f * M[c][q]
      }
    return [0, 1, 2].map((r) => M[r][3] / M[r][r])
  }
  return { u: fit(0), v: fit(1) }
}
