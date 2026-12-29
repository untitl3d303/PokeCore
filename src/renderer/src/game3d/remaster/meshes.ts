// Petits maillages instanciés : touffes de brins, feuille, caillou.
import { norme } from './sun'

export interface Shape {
  v: Float32Array
  i: Uint16Array
}

/** touffe : des brins de quelques segments ; sommets (côté, hauteur, numéro du brin) */
export function tuft(blades: number, segments: number): Shape {
  const v: number[] = [], i: number[] = []
  for (let b = 0; b < blades; b++) {
    const base = v.length / 3
    for (let s = 0; s < segments; s++) v.push(-1, s / segments, b, 1, s / segments, b)
    v.push(0, 1, b)
    for (let s = 0; s < segments - 1; s++) i.push(base + s * 2, base + s * 2 + 1, base + s * 2 + 2, base + s * 2 + 1, base + s * 2 + 3, base + s * 2 + 2)
    i.push(base + segments * 2 - 2, base + segments * 2 - 1, base + segments * 2)
  }
  return { v: new Float32Array(v), i: new Uint16Array(i) }
}

export const LEAF: Shape = {
  v: new Float32Array([0, 0, -0.5, -0.3, 0.12, -0.12, 0, -0.02, 0, 0.3, 0.12, -0.12, -0.24, 0.1, 0.22, 0.24, 0.1, 0.22, 0, 0.02, 0.56]),
  i: new Uint16Array([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 5, 4, 2, 6, 2, 5, 6])
}

/** icosaèdre redécoupé une fois */
export function pebble(): Shape {
  const t = (1 + Math.sqrt(5)) / 2
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norme)
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  const middle = new Map<string, number>()
  const mid = (a: number, b: number): number => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`
    let r = middle.get(k)
    if (r === undefined) middle.set(k, (r = v.push(norme(v[a].map((x, i) => x + v[b][i]))) - 1))
    return r
  }
  f = f.flatMap(([a, b, c]) => {
    const x = mid(a, b), y = mid(b, c), z = mid(c, a)
    return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]
  })
  return { v: new Float32Array(v.flat()), i: new Uint16Array(f.flat()) }
}
