// Images de détail des autres sols et murs, raccordables (même format que detailNature). Calcul pur.
import { canopee, herbe, terre } from './detailNature'
import { bruit, emballer, hasard, somme } from './noise'

export const LAYER_SIZE = 1024
const N = LAYER_SIZE
export const COUCHES = ['herbe', 'terre', 'sable', 'neige', 'pierre', 'bois', 'beton', 'asphalte', 'tissu', 'metal', 'roche', 'cime'] as const
export type Couche = (typeof COUCHES)[number]

const mod = (v: number): number => ((v % N) + N) % N

/** rides du vent et grains */
function sable(): Uint8Array {
  const al = hasard(301)
  const gros = somme(N, [[4, 0.6], [9, 0.4]], al), plis = somme(N, [[6, 0.6], [14, 0.4]], al), grain = somme(N, [[256, 0.5], [512, 0.5]], al), force = bruit(N, 5, al)
  const h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    const s = Math.sin(((y + 0.25 * x) / N) * 6.2832 * 16 * 1 + (plis[i] - 0.5) * 15)
    const ride = (0.5 + 0.5 * s) ** 1.5 * (0.25 + force[i])
    h[i] = 0.25 + gros[i] * 0.3 + ride * 0.09 + (grain[i] - 0.5) * 0.10
    t[i] = 0.86 + gros[i] * 0.12 + ride * 0.05 + (grain[i] - 0.5) * 0.62
  }
  for (let k = 0; k < 900; k++) { const x = Math.floor(al() * N), y = Math.floor(al() * N), r = 1 + al() * 2.2, v = al() < 0.6 ? 1.25 : 0.6; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b < r * r) { const i = mod(y + b) * N + mod(x + a); t[i] = v; h[i] += 0.05 } }
  return emballer(N, t, h, 3.2)
}
/** poudreuse : bosses douces, cristaux */
function neige(): Uint8Array {
  const al = hasard(303)
  const gros = somme(N, [[5, 0.5], [12, 0.3], [31, 0.2]], al), fin = somme(N, [[128, 0.4], [512, 0.6]], al)
  const h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) { h[i] = gros[i] * 0.7 + (fin[i] - 0.5) * 0.12 + 0.1; t[i] = 0.94 + gros[i] * 0.10 + (fin[i] - 0.5) * 0.14 + (al() > 0.996 ? 0.35 : 0) }
  return emballer(N, t, h, 3.0)
}
/** pierre taillée usée : trous, fêlures fines, taches */
function pierre(): Uint8Array {
  const al = hasard(305)
  const gros = somme(N, [[6, 0.4], [17, 0.35], [43, 0.25]], al), fin = somme(N, [[96, 0.4], [230, 0.35], [512, 0.25]], al), f1 = somme(N, [[7, 0.6], [23, 0.4]], al), tr = somme(N, [[64, 0.6], [140, 0.4]], al)
  const h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) {
    const fente = Math.max(0, 1 - Math.abs(f1[i] - 0.5) * 90) * Math.max(0, gros[i] * 2.4 - 1.0), trou = Math.max(0, 0.33 - tr[i]) * 3
    h[i] = 0.4 + gros[i] * 0.25 + (fin[i] - 0.5) * 0.22 - fente * 0.22 - trou * 0.28
    t[i] = 0.80 + gros[i] * 0.40 + (fin[i] - 0.5) * 0.50 - fente * 0.40 - trou * 0.35
  }
  return emballer(N, t, h, 2.6)
}
/** fibres du bois dans le sens x, nœuds */
function bois(): Uint8Array {
  const al = hasard(307)
  const g = (px: number, py: number): Float32Array => { const c = Float32Array.from({ length: px * py }, al), o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = (x / N) * px, fy = (y / N) * py, i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, s = u * u * (3 - 2 * u), w = v * v * (3 - 2 * v); const q = (a: number, b: number): number => c[(b % py) * px + (a % px)]; o[y * N + x] = (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - w) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * w } return o }
  const a = g(2, 60), b = g(4, 220), c = g(9, 400), gros = somme(N, [[3, 0.6], [8, 0.4]], al)
  const h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) { const veine = Math.abs(((a[i] * 5 + gros[i] * 3) % 1) - 0.5) * 2; const pore = Math.max(0, c[i] - 0.72) * 3; h[i] = 0.4 + b[i] * 0.2 + veine * 0.14 - pore * 0.28; t[i] = 0.70 + b[i] * 0.34 + veine * 0.22 + gros[i] * 0.10 - pore * 0.30 }
  return emballer(N, t, h, 2.0)
}
/** béton, enduit : grain serré, bulles, coulures légères */
function beton(): Uint8Array {
  const al = hasard(309)
  const gros = somme(N, [[4, 0.5], [11, 0.3], [29, 0.2]], al), fin = somme(N, [[200, 0.5], [512, 0.5]], al), h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) { h[i] = 0.5 + (gros[i] - 0.5) * 0.14 + (fin[i] - 0.5) * 0.10; t[i] = 0.88 + gros[i] * 0.22 + (fin[i] - 0.5) * 0.22 }
  for (let k = 0; k < 500; k++) { const x = al() * N, y = al() * N, r = 0.8 + al() ** 3 * 4; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (a * a + b * b < r * r) { const i = mod(Math.floor(y) + b) * N + mod(Math.floor(x) + a); h[i] -= 0.12; t[i] *= 0.82 } }
  return emballer(N, t, h, 2.0)
}
/** bitume : granulats serrés */
function asphalte(): Uint8Array {
  const al = hasard(311)
  const gros = somme(N, [[5, 0.6], [13, 0.4]], al), h = new Float32Array(N * N).fill(0.15), t = new Float32Array(N * N).fill(0.55)
  for (let k = 0; k < 26000; k++) {
    const x = al() * N, y = al() * N, r = 2 + al() ** 2 * 5.5, z = 0.3 + al() * 0.5, v = 0.62 + al() ** 2 * 0.95, e = 0.6 + al() * 0.4, an = al() * 6.28, ca = Math.cos(an), sa = Math.sin(an), R = Math.ceil(r)
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const u = (a * ca + b * sa) / r, w = (b * ca - a * sa) / (r * e), q = u * u + w * w; if (q > 1) continue; const i = mod(Math.floor(y) + b) * N + mod(Math.floor(x) + a), H = z - q * 0.25; if (H > h[i]) { h[i] = H; t[i] = v * (1 - q * 0.25) } }
  }
  for (let i = 0; i < N * N; i++) t[i] *= 0.85 + gros[i] * 0.3
  return emballer(N, t, h, 1.0)
}
/** moquette : fibres courtes en tous sens */
function tissu(): Uint8Array {
  const al = hasard(313)
  const gros = somme(N, [[5, 0.6], [15, 0.4]], al), h = new Float32Array(N * N).fill(0.1), t = new Float32Array(N * N).fill(0.6)
  for (let k = 0; k < 90000; k++) { let x = al() * N, y = al() * N, d = al() * 6.28; const z = 0.2 + al() * 0.6, v = 0.75 + al() * 0.55, L = 5 + al() * 8; for (let s = 0; s < L; s++) { const f = s / L; for (let q = 0; q < 2; q++) { const i = mod(Math.floor(y) + q) * N + mod(Math.floor(x)); const H = z + Math.sin(f * 3.14) * 0.15; if (H > h[i]) { h[i] = H; t[i] = v * (0.75 + 0.35 * Math.sin(f * 3.14)) } } x += Math.cos(d); y += Math.sin(d); d += (al() - 0.5) * 0.7 } }
  for (let i = 0; i < N * N; i++) t[i] *= 0.9 + gros[i] * 0.2
  return emballer(N, t, h, 0.9)
}
/** métal ou sol verni : rayures très fines, traces */
function metal(): Uint8Array {
  const al = hasard(315)
  const gros = somme(N, [[4, 0.5], [9, 0.3], [21, 0.2]], al), h = new Float32Array(N * N), t = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) { h[i] = 0.5 + (gros[i] - 0.5) * 0.10; t[i] = 0.95 + gros[i] * 0.10 }
  for (let k = 0; k < 700; k++) { let x = al() * N, y = al() * N, d = al() * 6.28; const L = 20 + al() * 160, v = al() < 0.5 ? 1.05 : 0.95, c = (al() - 0.5) * 0.01; for (let s = 0; s < L; s++) { const i = mod(Math.floor(y)) * N + mod(Math.floor(x)); t[i] *= v; h[i] -= 0.02; x += Math.cos(d); y += Math.sin(d); d += c } }
  return emballer(N, t, h, 1.4)
}
/** falaise : blocs à facettes, arêtes, strates */
function roche(): Uint8Array {
  const al = hasard(317)
  const h = new Float32Array(N * N), t = new Float32Array(N * N)
  const dx = somme(N, [[9, 0.6], [27, 0.4]], al), dy = somme(N, [[9, 0.6], [27, 0.4]], al), fin = somme(N, [[60, 0.35], [160, 0.35], [400, 0.3]], al)
  for (const [c, poids] of [[7, 0.55], [19, 0.3], [47, 0.15]] as const) {
    const px = Float32Array.from({ length: c * c * 4 }, al)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, X = ((x / N) + (dx[i] - 0.5) * 0.10) * c + c, Y = ((y / N) + (dy[i] - 0.5) * 0.10) * c + c, a = Math.floor(X), b = Math.floor(Y)
      let m = 9, m2 = 9, id = 0, ex = 0, ey = 0
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (((b + q) % c) * c + ((a + p) % c)) * 4, u = a + p + px[k] - X, v = b + q + px[k + 1] - Y, r = u * u + v * v; if (r < m) { m2 = m; m = r; id = k; ex = u; ey = v } else if (r < m2) m2 = r }
      const bord = Math.min(1, (Math.sqrt(m2) - Math.sqrt(m)) * 5)
      const plan = 0.5 + ex * (px[id + 2] - 0.5) * 1.3 + ey * (px[id + 3] - 0.5) * 1.3 + (px[id + 2] - 0.5) * 0.35
      h[i] += (plan * 0.85 + bord * 0.15) * poids
      t[i] += (0.72 + 0.28 * bord + (px[id + 3] - 0.5) * 0.35) * poids
    }
  }
  for (let i = 0; i < N * N; i++) { h[i] = h[i] * 0.85 + (fin[i] - 0.5) * 0.16 + 0.08; t[i] = t[i] * 0.9 + (fin[i] - 0.5) * 0.65 }
  return emballer(N, t, h, 2.4)
}

export const FABRIQUE: Record<Couche, () => Uint8Array> = { herbe, terre, sable, neige, pierre, bois, beton, asphalte, tissu, metal, roche, cime: canopee }
