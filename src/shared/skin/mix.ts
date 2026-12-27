// Tête d'un personnage sur le corps d'un autre, puis couleur des cheveux et de la peau.
import { lum } from '../avatarPixels'
import { BODY, HEAD, type Fig } from './cut'
export const dye = (c: number, target: number, lo: number, hi: number): number => {
  const span = Math.max(60, hi - lo), t = 0.62 + (lum(c) - (lo + hi) / 2) / span // 0.12 sombre, 1.12 clair
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(t <= 0.7 ? v * (0.35 + t * 0.93) : v + (255 - v) * Math.min(0.5, (t - 0.7) * 1.1))))
  return (f(target >> 16) << 16) | (f((target >> 8) & 255) << 8) | f(target & 255)
}
/** Bouche les trous du cou et enlève les points isolés que la coupe a laissés. */
function tidy(out: Int32Array, w: number, h: number, chin: number): void {
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && out[y * w + x] >= 0
  for (let n = 0; n < 4; n++) for (let y = chin - 2; y <= chin + 5 && y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (on(x, y)) continue
    const k = +on(x - 1, y) + +on(x + 1, y) + +on(x, y - 1) + +on(x, y + 1)
    if (k < 4 && !(k === 3 && on(x, y - 1) && on(x, y + 1) && (on(x - 1, y) ? on(x + 2, y) : on(x - 2, y)))) continue
    // la plus sombre des couleurs voisines : un contour, jamais une tache
    let c = -1
    for (const q of [y * w + x - 1, y * w + x + 1, (y - 1) * w + x, (y + 1) * w + x]) if (out[q] >= 0 && (c < 0 || lum(out[q]) < lum(c))) c = out[q]
    out[y * w + x] = c
  }
  const seen = new Uint8Array(w * h), groups: number[][] = []
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || out[s] < 0) continue
    const todo = [s], g: number[] = []
    seen[s] = 1
    while (todo.length) { const q = todo.pop()!, x = q % w, y = Math.floor(q / w); g.push(q); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy) && !seen[q + dy * w + dx]) { seen[q + dy * w + dx] = 1; todo.push(q + dy * w + dx) } }
    groups.push(g)
  }
  if (groups.length > 1) for (const g of groups) if (g.length <= 8) for (const q of g) out[q] = -1
}
/** Même ombre, autre peau : chaque teinte garde son écart avec la plus claire. */
export const tan = (c: number, target: number, ref: number): number => {
  const f = (s: number): number => Math.min(255, Math.round((((target >> s) & 255) * ((c >> s) & 255)) / Math.max(1, (ref >> s) & 255)))
  return (f(16) << 16) | (f(8) << 8) | f(0)
}
/** Une vue : la tête de `head` sur le corps de `body` ; couleurs -1 = celles du jeu. */
export function mix(head: Fig, body: Fig, v: number, hair: number, skin = -1): Int32Array {
  const { w, h } = body, own = head === body
  const mine = [...head.tone].map((i) => head.pal[i])
  const ref = mine.reduce((a, b) => (lum(b) > lum(a) ? b : a), mine[0] ?? 0xffffff)
  let lo = 255, hi = 0
  if (hair >= 0) for (const i of head.hair) { const l = lum(head.pal[i]); lo = Math.min(lo, l); hi = Math.max(hi, l) }
  const bp = body.px[v]
  const out = new Int32Array(w * h).fill(-1), hp = head.px[v]
  const at = v === 2 ? body.side : body.chin, dy = at - (v === 2 ? head.side : head.chin), dx = own || v !== 2 ? 0 : head.lean - body.lean
  if (!own) {
    for (let p = 0; p < w * h; p++) {
      const i = bp[p]
      if (!i || !(body.part[v][p] & BODY)) continue
      let c = body.pal[i]
      if (mine.length && body.flesh[v][p]) { c = mine.reduce((b, m) => (Math.abs(lum(m) - lum(c)) < Math.abs(lum(b) - lum(c)) ? m : b)); if (skin >= 0) c = tan(c, skin, ref) }
      out[p] = c
    }
    // corps caché par les cheveux longs de son propriétaire : la couleur juste à côté
    for (let n = 0; n < 3; n++) {
      const add: [number, number][] = []
      for (let y = at; y < h; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; if (out[p] >= 0 || body.part[v][p] !== HEAD || (y === at && v !== 1)) continue; const q = [p - 1, p + 1, p + w, p - w].find((k) => out[k] >= 0 && lum(out[k]) > 46); if (q !== undefined) add.push([p, q]) }
      for (const [p, q] of add) out[p] = out[q]
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, Y = y + dy, X = x + dx
    if (!hp[p] || !(own || head.part[v][p] & HEAD) || Y < 0 || Y >= h || X < 0 || X >= w) continue
    const c = head.pal[hp[p]]
    out[Y * w + X] = hair >= 0 && head.tint[v][p] ? dye(c, hair, lo, hi) : skin >= 0 && head.flesh[v][p] ? tan(c, skin, ref) : c
  }
  if (!own) {
    tidy(out, w, h, at)
    // plus bas, une mèche enlevée au corps : jamais un trou au milieu
    for (let p = w; p < w * (h - 1); p++) if (out[p] < 0 && bp[p] && p % w && p % w < w - 1) {
      const near = [out[p - 1], out[p + 1], out[p - w], out[p + w]]
      if (near.every((c) => c >= 0)) out[p] = near.reduce((a, b) => (lum(b) < lum(a) ? b : a))
    }
  }
  return out
}
/** Corps qu'on peut donner à une autre tête : debout, entier, pas caché par des cheveux longs. */
export function goodBody(f: Fig): boolean {
  let n = 0, low = 0, side0 = 99, side1 = 0
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { if (f.part[0][y * f.w + x] & BODY) { n++; low = y } if (f.part[2][y * f.w + x] & BODY) { side0 = Math.min(side0, x); side1 = Math.max(side1, x) } }
  return f.sure && !f.odd && f.holes <= 14 && low >= f.h - 5 && n >= (f.w === 24 ? 60 : 42) && low - f.chin >= 4 && side1 - side0 < (f.w === 24 ? 16 : 15)
}
export const canDye = (f: Fig): boolean => { let n = 0; for (const t of f.tint) for (const k of t) n += k; return n >= 12 }
