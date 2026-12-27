// Listes de commandes du processeur 3D de la DS (« display lists ») -> triangles, et petites matrices 4x3.
// Convention du matériel : vecteur ligne, p' = p * M ; lignes 0-2 rotation/échelle, ligne 3 translation.
import { s16, u32 } from './g3d'

export type Mtx = Float64Array // 12 nombres

export const identity = (): Mtx => Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])

/** a puis b : p * a * b. */
export function mul(a: Mtx, b: Mtx): Mtx {
  const o = new Float64Array(12)
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0)
  return o
}

export const apply = (m: Mtx, x: number, y: number, z: number): [number, number, number] => [
  x * m[0] + y * m[3] + z * m[6] + m[9],
  x * m[1] + y * m[4] + z * m[7] + m[10],
  x * m[2] + y * m[5] + z * m[8] + m[11]
]

/** Sommet produit : position (repère du terrain), coordonnées de texture en texels, couleur 0-31. */
export interface GxVertex {
  p: [number, number, number]
  st: [number, number]
  c: [number, number, number]
}

export interface GxState {
  mtx: Mtx // matrice courante (celle du nœud)
  stack: Mtx[] // pile des matrices (remplie par le programme du modèle)
  color: [number, number, number] // couleur de départ des sommets
  posScale: number
  /** La liste porte sa propre mise à l'échelle (modèles à articulations mêlées) : ne pas la compter deux fois. */
  listScale?: boolean
  /** Éclairage facultatif : couleur d'un sommet d'après sa normale (repère du terrain). Absent : normales ignorées. */
  shade?: (normal: [number, number, number]) => [number, number, number]
}

// Nombre de paramètres (mots de 32 bits) de chaque commande.
const PARAMS: Record<number, number> = {
  0x10: 1, 0x11: 0, 0x12: 1, 0x13: 1, 0x14: 1, 0x15: 0, 0x16: 16, 0x17: 12, 0x18: 16, 0x19: 12, 0x1a: 9, 0x1b: 3, 0x1c: 3,
  0x20: 1, 0x21: 1, 0x22: 1, 0x23: 2, 0x24: 1, 0x25: 1, 0x26: 1, 0x27: 1, 0x28: 1, 0x29: 1, 0x2a: 1, 0x2b: 1,
  0x30: 1, 0x31: 1, 0x32: 1, 0x33: 1, 0x34: 32, 0x40: 1, 0x41: 0, 0x50: 1, 0x60: 1, 0x70: 3, 0x71: 2, 0x72: 1
}

const s10 = (v: number, shift: number): number => ((v >> shift) << 22) >> 22
const fx = (v: number): number => v / 4096

/** Exécute une liste de commandes ; chaque triangle (sens du jeu) est donné à `tri`. */
export function runDisplayList(b: Uint8Array, start: number, size: number, st: GxState, tri: (a: GxVertex, b: GxVertex, c: GxVertex) => void): void {
  let m = st.mtx
  const saved: Mtx[] = []
  let color = st.color
  let tex: [number, number] = [0, 0]
  let pos: [number, number, number] = [0, 0, 0]
  let prim = 0
  let strip: GxVertex[] = []
  let k = st.posScale
  const vertex = (): void => {
    const v: GxVertex = { p: apply(m, pos[0] * k, pos[1] * k, pos[2] * k), st: tex, c: color }
    strip.push(v)
    const n = strip.length
    if (prim === 0 && n === 3) {
      tri(strip[0], strip[1], strip[2])
      strip = []
    } else if (prim === 1 && n === 4) {
      tri(strip[0], strip[1], strip[2])
      tri(strip[0], strip[2], strip[3])
      strip = []
    } else if (prim === 2 && n >= 3) {
      if (n % 2) tri(strip[n - 3], strip[n - 2], strip[n - 1])
      else tri(strip[n - 2], strip[n - 3], strip[n - 1])
    } else if (prim === 3 && n >= 4 && n % 2 === 0) {
      tri(strip[n - 4], strip[n - 3], strip[n - 1])
      tri(strip[n - 4], strip[n - 1], strip[n - 2])
    }
  }
  const mat = (o: number, rows: number, cols: number): Mtx => {
    const r = identity()
    for (let i = 0; i < rows; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = fx(u32(b, o + (i * cols + j) * 4) | 0)
    return r
  }
  let o = start
  const end = Math.min(b.length, start + size)
  while (o + 4 <= end) {
    const cmds = [b[o], b[o + 1], b[o + 2], b[o + 3]]
    o += 4
    for (const cmd of cmds) {
      const n = PARAMS[cmd] ?? 0
      const p = o
      o += n * 4
      const w = u32(b, p)
      switch (cmd) {
        case 0x11: saved.push(m); break
        case 0x12: m = saved.pop() ?? m; break
        case 0x13: st.stack[w & 31] = m; break
        case 0x14: m = st.stack[w & 31] ?? m; break
        case 0x15: m = identity(); break
        case 0x16: m = mat(p, 4, 4); break
        case 0x17: m = mat(p, 4, 3); break
        case 0x18: m = mul(mat(p, 4, 4), m); break
        case 0x19: m = mul(mat(p, 4, 3), m); break
        case 0x1a: m = mul(mat(p, 3, 3), m); break
        case 0x1b: if (st.listScale) k = 1; m = mul(Float64Array.from([fx(w | 0), 0, 0, 0, fx(u32(b, p + 4) | 0), 0, 0, 0, fx(u32(b, p + 8) | 0), 0, 0, 0]), m); break
        case 0x1c: m = mul(Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1, fx(w | 0), fx(u32(b, p + 4) | 0), fx(u32(b, p + 8) | 0)]), m); break
        case 0x20: color = [w & 31, (w >> 5) & 31, (w >> 10) & 31]; break
        case 0x21: {
          if (!st.shade) break
          const n: [number, number, number] = [s10(w, 0) / 512, s10(w, 10) / 512, s10(w, 20) / 512]
          const t = apply(m, n[0], n[1], n[2])
          const x = t[0] - m[9]
          const y = t[1] - m[10]
          const z = t[2] - m[11]
          const l = Math.hypot(x, y, z) || 1
          color = st.shade([x / l, y / l, z / l])
          break
        }
        case 0x22: tex = [s16(b, p) / 16, s16(b, p + 2) / 16]; break
        case 0x23: pos = [fx(s16(b, p)), fx(s16(b, p + 2)), fx(s16(b, p + 4))]; vertex(); break
        case 0x24: pos = [s10(w, 0) / 64, s10(w, 10) / 64, s10(w, 20) / 64]; vertex(); break
        case 0x25: pos = [fx(s16(b, p)), fx(s16(b, p + 2)), pos[2]]; vertex(); break
        case 0x26: pos = [fx(s16(b, p)), pos[1], fx(s16(b, p + 2))]; vertex(); break
        case 0x27: pos = [pos[0], fx(s16(b, p)), fx(s16(b, p + 2))]; vertex(); break
        case 0x28: pos = [pos[0] + fx(s10(w, 0)), pos[1] + fx(s10(w, 10)), pos[2] + fx(s10(w, 20))]; vertex(); break
        case 0x40: prim = w & 3; strip = []; break
        case 0x41: strip = []; break
      }
    }
  }
}
