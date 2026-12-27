// Auto : le personnage d'un autre jeu qui ressemble le plus au modèle. Tête et corps choisis à part.
import { lum as lumi } from '../avatarPixels'
import { isDsRegion as ds } from '../game'
import { BODY, HEAD } from './cut'
import { canDye } from './mix'
import { FICHE, PAREIL } from './people'
import { COPY, SKIN_REGIONS as REGIONS, type Skin, type SkinRegion } from './skins'
import { figOf, fits, wardrobe } from './wardrobe'

const heads = (r: SkinRegion): number[] => wardrobe(r)?.heads ?? []
const bodies = (r: SkinRegion): number[] => wardrobe(r)?.bodies ?? []
const fig = (r: SkinRegion, id: number): ReturnType<typeof figOf> => figOf(wardrobe(r)!, id)
type Cell = [number, number, number] | null
const GW = 10, GH = 10, W = [1, 0.7, 0.5]
const cache = new Map<string, Cell[]>()
function grid(r: SkinRegion, id: number, part: number): Cell[] {
  const k = r + id + '/' + part, had = cache.get(k)
  if (had) return had
  const f = fig(r, id), out: Cell[] = []
  for (let v = 0; v < 3; v++) {
    let x0 = 99, x1 = 0, y0 = 99, y1 = 0
    f.part[v].forEach((q, p) => { if (q & part) { const x = p % f.w, y = Math.floor(p / f.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } })
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      let n = 0, t = 0
      const s: [number, number, number] = [0, 0, 0]
      for (let y = Math.floor((j * h) / GH); y < Math.max(Math.floor((j * h) / GH) + 1, ((j + 1) * h) / GH); y++) for (let x = Math.floor((i * w) / GW); x < Math.max(Math.floor((i * w) / GW) + 1, ((i + 1) * w) / GW); x++) {
        t++
        const p = (y + y0) * f.w + x + x0
        if (!(f.part[v][p] & part)) continue
        n++
        const c = f.pal[f.px[v][p]], R = c >> 16, G = (c >> 8) & 255, B = c & 255, Y = 0.3 * R + 0.59 * G + 0.11 * B
        s[0] += Y * 0.6; s[1] += (R - Y) * 1.1; s[2] += (B - Y) * 1.1
      }
      out.push(n * 2 >= t ? [s[0] / n, s[1] / n, s[2] / n] : null)
    }
  }
  cache.set(k, out)
  return out
}
const far = (a: Cell[], b: Cell[]): number => a.reduce((t, p, k) => { const q = b[k]; return t + W[Math.floor(k / (GW * GH))] * (p && q ? Math.min(90, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])) : p || q ? 45 : 0) }, 0)
/** Couleur moyenne des cheveux (la partie éclairée), ou -1. */
function hairOf(r: SkinRegion, id: number): number {
  const f = fig(r, id)
  if (!canDye(f)) return -1
  const n = new Map<number, number>()
  f.tint.forEach((t, v) => t.forEach((on, p) => { if (on) n.set(f.px[v][p], (n.get(f.px[v][p]) ?? 0) + 1) }))
  const top = Math.max(...[...n.keys()].map((i) => lumi(f.pal[i])))
  return mean([...n].filter(([i]) => lumi(f.pal[i]) >= top * 0.5).map(([i, k]) => [f.pal[i], k]))
}
/** Couleur du chapeau : ce qui, en haut de la tête, n'est ni cheveu, ni peau, ni contour. */
function hatOf(r: SkinRegion, id: number): number {
  const f = fig(r, id), l: [number, number][] = []
  f.px.forEach((px, v) => px.forEach((i, p) => { if (i && Math.floor(p / f.w) < f.chin - 3 && f.part[v][p] & HEAD && !f.tint[v][p] && !f.flesh[v][p] && lumi(f.pal[i]) > 40) l.push([f.pal[i], 1]) }))
  return l.length ? mean(l) : -1
}
const mean = (l: [number, number][]): number => { let a = 0, b = 0, c = 0, n = 0; for (const [x, k] of l) { a += (x >> 16) * k; b += ((x >> 8) & 255) * k; c += (x & 255) * k; n += k } return (Math.round(a / n) << 16) | (Math.round(b / n) << 8) | Math.round(c / n) }
const gap = (a: number, b: number): number => (a < 0 || b < 0 ? 120 : Math.hypot((a >> 16) - (b >> 16), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255)))
const PROCHES: Record<string, number> = { bc: 18, cm: 20, bk: 18, ck: 22, bm: 25, bp: 28, cp: 35, in: 30, mt: 25, bn: 35, kn: 30, kt: 30, bt: 28, '.n': 32, '.i': 32 }
const COUPES: Record<string, number> = { cp: 14, lq: 20, hl: 20, hq: 16, cl: 32, dx: 12, ch: 30, cq: 35, cd: 40, lp: 35, hp: 28 }
const pair = (t: Record<string, number>, a: string, b: string, none: number): number => (a === b ? 0 : t[[a, b].sort().join('')] ?? none)
const memo = new Map<string, number[]>()
/** Têtes du jeu `to`, de la plus ressemblante à la moins. */
export function likeHeads(from: SkinRegion, id: number, to: SkinRegion): number[] {
  const k = from + id + to, had = memo.get(k)
  if (had) return had
  const a = FICHE[from][id] ?? 'g.c'
  // Platine et HeartGold partagent leurs figurants : le même numéro est le même personnage
  const twin = ds(from) && ds(to) && id !== 0 && id !== 97 && FICHE[from][id] === FICHE[to][id] && heads(to).includes(id) ? id : -1
  const A = REGIONS.indexOf(from), B = REGIONS.indexOf(to), same: number[] = []
  // le rang dans la liste d'origine compte : d'abord les lignes où ce personnage est le premier cité
  for (const row of [...PAREIL].sort((p, q) => (p[A].indexOf(id) + 99) % 99 - ((q[A].indexOf(id) + 99) % 99))) if (row[A].includes(id)) for (const t of row[B]) if (!same.includes(t) && heads(to).includes(t)) same.push(t)
  const hair = hairOf(from, id), hat = a[1] === '.' ? -1 : hatOf(from, id), ga = grid(from, id, HEAD)
  const score = (t: number): number => {
    if (t === twin) return -100
    if (same.includes(t)) return -50 + same.indexOf(t)
    const b = FICHE[to][t] ?? 'g.c', old = (c: string): boolean => c === 'v' || c === 'w', girl = (c: string): boolean => c === 'f' || c === 'w'
    let s = (girl(a[0]) !== girl(b[0]) ? 60 : 0) + (old(a[0]) !== old(b[0]) ? 45 : 0) + pair(PROCHES, a[1], b[1], a[1] === '.' || b[1] === '.' ? 70 : 45) + pair(COUPES, a[2], b[2], 50) * (a[1] === '.' || b[1] === '.' ? 1 : 0.5)
    for (const x of ['L', 'B']) if (a.includes(x, 3) !== b.includes(x, 3)) s += 12
    if (hat >= 0 && b[1] !== '.') s += gap(hat, hatOf(to, t)) * 0.25
    const h = hairOf(to, t)
    if (hair >= 0) s += h < 0 ? 15 : gap(hair, h) * 0.07
    return s + far(ga, grid(to, t, HEAD)) / 400
  }
  const out = heads(to).map((t) => [t, score(t)]).sort((x, y) => x[1] - y[1]).map((x) => x[0])
  memo.set(k, out)
  return out
}
function likeBodies(from: SkinRegion, id: number, to: SkinRegion, head: number): number[] {
  const g = grid(from, id, BODY), girl = (r: SkinRegion, i: number): boolean => 'fw'.includes((FICHE[r][i] ?? 'g')[0])
  // la tenue du même personnage, ou de son équivalent, passe devant si elle existe
  const A = REGIONS.indexOf(from), B = REGIONS.indexOf(to)
  const near = likeHeads(from, id, to)[0], row = PAREIL.find((p) => p[A][0] === id)
  const twin = (t: number): boolean => (row ? row[B][0] === t : ds(from) && ds(to) && t === id && id !== 0 && id !== 97)
  return bodies(to).map((t) => [t, far(g, grid(to, t, BODY)) / 100 + (girl(from, id) !== girl(to, t) ? 9 : 0) - (twin(t) ? 40 : t === near ? 9 : 0) - (t === head ? 2 : 0)]).sort((x, y) => x[1] - y[1]).map((x) => x[0])
}
/** Le personnage du jeu `to` qui ressemble le plus : tête et corps choisis à part, cheveux teints comme le modèle s'il le faut. */
export function nearest(from: SkinRegion, s: Skin, to: SkinRegion, rank: number): Skin {
  const head = likeHeads(from, s[0], to)[rank], body = likeBodies(from, s[1], to, head)[0]
  let hair = s[2]
  if (!hair) { const a = hairOf(from, s[0]), b = hairOf(to, head); if (a >= 0 && b >= 0 && gap(a, b) > 55) hair = COPY + a }
  return [head, body, hair, s[3]]
}
