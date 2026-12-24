// Applis de la montre qui regardent le terrain : objets cachés, carte à repères, baies. Code pur.
import { blit, type Img } from './dsImg'
import { DEFAULT_MARKS, type WatchArt, type WatchPoint, type WatchSprite, type WatchState } from './sinnohWatchArt'

const put = (dst: Img, s: WatchSprite, x: number, y: number): void => void blit(dst, s.img, x + s.x, y + s.y)

// ---- objets cachés ----
export interface Ping extends WatchPoint { phase: number } // onde partie du doigt
export const PING_WAVES = 5
export const PING_END = 18 // temps (de 120 ms) avant que tout s'efface
const RADII = [8, 24, 48] // rayon de recherche selon la portée de l'objet
const inSearch = (x: number, y: number): boolean => x >= 24 && x < 200 && y >= 24 && y < 168
export const searchPoint = (p: WatchPoint): Ping | null => (inSearch(p.x, p.y) ? { x: p.x, y: p.y, phase: 0 } : null)

/** Objets montrés par un toucher : ceux dont le doigt est assez près. */
export function dowse(hidden: WatchState['data']['hidden'], tap: WatchPoint): (WatchPoint & { range: number })[] {
  return hidden
    .map((h) => ({ x: 112 + 11 * h.dx, y: 101 + 11 * h.dz, range: h.range }))
    .filter((h) => Math.hypot(h.x - tap.x, h.y - tap.y) <= RADII[Math.min(2, h.range)])
}

export function drawDowsing(dst: Img, art: WatchArt, s: WatchState, ping: Ping | null): void {
  if (!ping) return
  put(dst, art.dowsing.ring[Math.min(PING_WAVES - 1, ping.phase)], ping.x, ping.y)
  if (ping.phase < 2) return
  for (const h of dowse(s.data.hidden, ping)) put(dst, art.dowsing.items[Math.min(2, h.range)], h.x, h.y)
}

// ---- cartes ----
/** Bloc de la région -> pixel de l'écran (les cinq premières rangées sont hors de la carte). */
export const mapPixel = (cell: WatchPoint): WatchPoint => ({ x: 26 + 6 * cell.x, y: cell.y < 5 ? 0 : 24 + 6 * (cell.y - 5) })

export const marksOf = (s: WatchState): WatchPoint[] => DEFAULT_MARKS.map((d, i) => s.data.marks[i] ?? d)
export const clampMark = (p: WatchPoint): WatchPoint => ({ x: Math.round(Math.min(200, Math.max(24, p.x))), y: Math.round(Math.min(168, Math.max(24, p.y))) })
/** Repère sous le doigt (le dernier dessiné d'abord), -1 sinon. */
export function markAt(marks: WatchPoint[], p: WatchPoint): number {
  for (let i = marks.length - 1; i >= 0; i--) if (Math.abs(marks[i].x - p.x) <= 8 && Math.abs(marks[i].y - p.y) <= 8) return i
  return -1
}
export interface Held { index: number; x: number; y: number } // repère que le joueur déplace

export function drawMap(dst: Img, art: WatchArt, s: WatchState, held: Held | null): void {
  for (const r of s.data.roamers) {
    const p = mapPixel(r)
    put(dst, art.map.roamer, p.x, p.y)
  }
  marksOf(s).forEach((m, i) => {
    if (held?.index !== i) put(dst, art.map.marks[i], m.x, m.y)
  })
  if (s.data.player) {
    const p = mapPixel(s.data.player)
    put(dst, art.map.cursor, p.x, p.y)
  }
  if (held) put(dst, art.map.held[held.index], held.x, held.y)
}

export function drawBerries(dst: Img, art: WatchArt, s: WatchState): void {
  blit(dst, art.berryTitle, 144, 160)
  for (const b of s.data.berries) {
    const p = mapPixel(b)
    put(dst, art.map.berry, p.x, p.y)
  }
  if (s.data.player) {
    const p = mapPixel(s.data.player)
    put(dst, art.map.cursor, p.x, p.y)
  }
}
