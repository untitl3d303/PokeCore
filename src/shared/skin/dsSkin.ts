// Peau des personnages DS (24 x 28, face / dos / gauche) : visage, crâne, mains ; un chapeau couleur peau en est séparé.
import { hue, lum, sat } from '../avatarPixels'

export const DW = 24, DH = 28
export interface DsSheet { pal: number[]; px: Uint8Array } // 3 vues côte à côte
const near = (a: number, b: number): number => { const f = (c: number): number[] => [c >> 16, (c >> 8) & 255, c & 255], p = f(a), q = f(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }
const at = (v: number, x: number, y: number): number => y * DW * 3 + v * DW + x

/** 1 = pixel de peau ; null si aucun visage. */
export function dsSkin(s: DsSheet): Uint8Array | null {
  const g = (v: number, x: number, y: number): number => (x < 0 || y < 0 || x >= DW || y >= DH ? 0 : s.px[at(v, x, y)])
  const col = (i: number): number => s.pal[i]
  // peau : couleur la plus fréquente, chaude et claire, au milieu du visage
  const n = new Map<number, number>()
  for (let y = 12; y <= 20; y++) for (let x = 8; x < 16; x++) { const i = g(0, x, y), c = col(i); if (i && (c >> 16) > 150 && lum(c) > 105 && hue(c) >= 8 && hue(c) <= 45 && sat(c) < 0.62) n.set(i, (n.get(i) ?? 0) + 1) }
  if (!n.size) return null
  const main = [...n].sort((a, b) => b[1] - a[1])[0][0]
  if (n.get(main)! < 8) return null
  const skinC = new Set([main])
  for (const [i, k] of n) if (k >= 2 && Math.abs(hue(col(i)) - hue(col(main))) < 16 && near(col(i), col(main)) < 95) skinC.add(i)
  const isSkin = (v: number, x: number, y: number): boolean => skinC.has(g(v, x, y))
  // menton : dernière ligne du visage au centre
  const row = (y: number): number => { let k = 0; for (let x = 8; x < 16; x++) if (isSkin(0, x, y)) k++; return k }
  let top = 0
  for (let y = 14; y < 21; y++) if (row(y) >= 3) { top = y; break }
  if (!top) return null
  let chin = top
  for (let y = top; y <= 21; y++) if (row(y) >= 2) chin = y; else if (row(y + 1) < 2) break
  chin = Math.max(18, Math.min(chin, 20))
  // peau reliée au visage (front, crâne chauve) ; un chapeau couleur peau en est séparé par son bord
  const face = new Set<number>()
  for (const v of [0, 2]) {
    const todo: [number, number][] = []
    for (let y = 16; y <= 18; y++) for (let x = v ? 4 : 8; x < (v ? 13 : 16); x++) if (isSkin(v, x, y)) todo.push([x, y])
    while (todo.length) { const [x, y] = todo.pop()!, p = at(v, x, y); if (x < 0 || y < 0 || x >= DW || y > chin || face.has(p) || !isSkin(v, x, y)) continue; face.add(p); todo.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]) }
  }
  let high0 = 0, cap = 0
  for (let y = 2; y < 13; y++) for (let x = 5; x < 19; x++) if (isSkin(0, x, y)) { high0++; if (!face.has(at(0, x, y))) cap++ }
  const skinHat = high0 > 12 && cap > high0 * 0.6 // chapeau couleur peau
  const realSkin = (v: number, x: number, y: number): boolean => isSkin(v, x, y) && (y > chin || !skinHat || (v === 1 ? y >= 15 : face.has(at(v, x, y)) || y >= 16))
  const skin = new Uint8Array(s.px.length)
  for (let v = 0; v < 3; v++) for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) if (realSkin(v, x, y)) skin[at(v, x, y)] = 1
  return skin
}
