// Testeur de capacités : type de l'attaque contre un ou deux types de la cible. Code pur, tableau lu dans la ROM.
import { blit, type Img } from './dsImg'
import type { WatchArt, WatchBox } from './sinnohWatchArt'

// types dans l'ordre où la montre les fait défiler (numéros de la DS, 9 = sans type)
export const WATCH_TYPES: readonly number[] = [0, 10, 11, 13, 12, 15, 1, 3, 4, 2, 14, 6, 5, 7, 16, 17, 8]
export interface Matchup { attack: number; first: number; second: number | null }
export const MATCHUP_START: Matchup = { attack: 0, first: 0, second: null }

function turn(type: number | null, by: 1 | -1, optional: boolean): number | null {
  const n = WATCH_TYPES.length
  const at = type === null ? (by > 0 ? -1 : n) : WATCH_TYPES.indexOf(type)
  const next = at + by
  if (next < 0 || next >= n) return optional ? null : WATCH_TYPES[(next + n) % n]
  return WATCH_TYPES[next]
}

/** Nombre de « ! » : 0 sans effet, 1 et 2 peu efficace, 3 normal, 4 et 5 très efficace. */
export function matchupMarks(chart: number[][], m: Matchup): number {
  const hit = (t: number): number => chart[m.attack][t]
  const targets = m.second === null || m.second === m.first ? [m.first] : [m.first, m.second]
  if (targets.some((t) => hit(t) === 0)) return 0
  return targets.reduce((n, t) => n + (hit(t) > 10 ? 1 : hit(t) < 10 ? -1 : 0), 3)
}

// boutons : centre du dessin, sens, ligne changée
const ARROWS: { x: number; y: number; by: 1 | -1; row: keyof Matchup }[] = [
  { x: 28, y: 128, by: -1, row: 'attack' }, { x: 116, y: 128, by: 1, row: 'attack' },
  { x: 108, y: 40, by: -1, row: 'first' }, { x: 196, y: 40, by: 1, row: 'first' },
  { x: 108, y: 72, by: -1, row: 'second' }, { x: 196, y: 72, by: 1, row: 'second' }
]
export const matchupKeys = (m: Matchup): { box: WatchBox; row: keyof Matchup; by: number; next: Matchup }[] =>
  ARROWS.map((a) => ({ box: { x: a.x - 12, y: a.y - 16, w: 24, h: 32 }, row: a.row, by: a.by, next: { ...m, [a.row]: turn(m[a.row], a.by, a.row === 'second') } }))

export function drawMatchup(dst: Img, art: WatchArt, m: Matchup): void {
  const { left, right, on, off, chart, types, texts } = art.moves
  for (const a of ARROWS) {
    const s = a.by < 0 ? left : right
    blit(dst, s.img, a.x + s.x, a.y + s.y)
  }
  const centred = (img: Img, x: number, w: number, y: number): void => void blit(dst, img, x + ((w - img.width) >> 1), y)
  centred(types[m.attack], 48, 48, 120)
  centred(types[m.first], 128, 48, 32)
  centred(m.second === null ? texts[6] : types[m.second], 128, 48, 64)
  const marks = matchupMarks(chart, m)
  for (let i = 0; i < 5; i++) {
    const s = i < marks ? on : off
    blit(dst, s.img, 44 + 8 * i + s.x, 48 + s.y)
  }
  blit(dst, texts[marks].width ? texts[marks] : texts[0], 24, 152)
}
