// Montre de Sinnoh : images lues dans la ROM (main/nds/gen4/gen4Watch) assemblées en un écran. Code pur.
import { blit, canvas, cut, fill, type Img } from './dsImg'
import type { WatchApp } from './sinnohWatchApps'
import type { WatchArt, WatchBox, WatchState } from './sinnohWatchArt'
import { CALC_KEYS, CALC_START, calcPress, drawCalc, type Calc } from './sinnohWatchCalc'
import { drawMatchup, MATCHUP_START, matchupKeys, type Matchup } from './sinnohWatchMoves'
import { AFFINITY_START, affinityKeys, drawAffinity, drawDaycare, drawFriends, drawHistory, type Affinity, type Touch } from './sinnohWatchMons'

import { drawWatchMore } from './sinnohWatchAppDraw'
import { drawBerries, drawDowsing, drawMap, type Held, type Ping } from './sinnohWatchMap'

export { WATCH_APPS, watchApps, type WatchApp } from './sinnohWatchApps'
export { EMPTY_WATCH_DATA, type WatchArt, type WatchBox, type WatchData, type WatchPoint, type WatchState } from './sinnohWatchArt'

export const WATCH_MAX_STEPS = 99999

/** Ce que le joueur a touché dans l'appli affichée ; remis à neuf quand on en change. */
export interface WatchUi { calc: Calc; touch: Touch | null; moves: Matchup; affinity: Affinity; ping: Ping | null; held: Held | null }
export const WATCH_UI: WatchUi = { calc: CALC_START, touch: null, moves: MATCHUP_START, affinity: AFFINITY_START, ping: null, held: null }
export interface WatchKey { box: WatchBox; label: [string, string]; ui: WatchUi }

const EDGE = 4
const VIEW = { x: 16, y: 16, w: 192, h: 160 } // partie de l'écran visible dans le boîtier
export const WATCH_W = VIEW.w + 2 * EDGE
const BAR_Y = EDGE + VIEW.h
const BAR_H = 20
export const WATCH_H = BAR_Y + BAR_H + EDGE
export const WATCH_HITS: Record<'prev' | 'next', WatchBox> = {
  prev: { x: EDGE, y: BAR_Y, w: 32, h: BAR_H },
  next: { x: WATCH_W - EDGE - 32, y: BAR_Y, w: 32, h: BAR_H }
}
export const WATCH_RESET: WatchBox = { x: EDGE + 66, y: EDGE + 84, w: 64, h: 56 }
export const WATCH_TAB = { w: 92, h: 34 }

const CLOCK_X = [3, 8, 15, 20]
const MONS = [[64, 36], [160, 36], [64, 84], [160, 84], [64, 132], [160, 132]]
const BARS = [[32, 64], [128, 64], [32, 112], [128, 112], [32, 160], [128, 160]]

const digitsOf = (n: number, count: number): number[] => [...String(n).padStart(count, '0')].map(Number)
const clockDigits = (s: WatchState): number[] => [...digitsOf(s.hours, 2), ...digitsOf(s.minutes, 2)]

function framed(art: WatchArt, w: number, h: number): Img {
  const out = canvas(w, h)
  fill(out, 0, 0, w, h, art.dark)
  fill(out, 2, 2, w - 4, h - 4, art.mid)
  fill(out, EDGE, EDGE, w - 2 * EDGE, h - 2 * EDGE, art.back)
  return out
}

const small = (dst: Img, art: WatchArt, n: number, x: number, y: number): void => void blit(dst, art.small[n].img, x + art.small[n].x, y + art.small[n].y)

/** Flèche pleine de 8 pixels, pointe à gauche ou à droite. */
function arrow(dst: Img, box: WatchBox, dir: 'left' | 'right', color: number[]): void {
  const cx = box.x + (box.w >> 1)
  const cy = box.y + (box.h >> 1)
  for (let i = 0; i < 5; i++) {
    fill(dst, dir === 'left' ? cx + 2 - i : cx - 3 + i, cy - 5 + i, 1, 10 - 2 * i, color)
  }
}

/** Zone de l'écran DS -> zone dans le dessin de la montre. */
const inFrame = (b: WatchBox): WatchBox => ({ ...b, x: b.x - VIEW.x + EDGE, y: b.y - VIEW.y + EDGE })

/** Boutons tactiles de l'appli, en pixels du dessin. */
/** Coin de l'écran DS dans le dessin de la montre, et partie visible (pour les applis qu'on touche n'importe où). */
export const WATCH_SURFACE = { box: { x: EDGE, y: EDGE, w: VIEW.w, h: VIEW.h }, origin: { x: VIEW.x, y: VIEW.y } }

export function watchKeys(app: WatchApp, s: WatchState, ui: WatchUi): WatchKey[] {
  const key = (box: WatchBox, fr: string, en: string, next: Partial<WatchUi>): WatchKey => ({ box: inFrame(box), label: [fr, en], ui: { ...ui, ...next } })
  if (app === 'calc') return CALC_KEYS.map((k) => key(k.box, k.key, k.key, { calc: calcPress(ui.calc, k.key) }))
  if (app === 'moves') {
    const rows = { attack: ['Attaque', 'Attack'], first: ['Type de la cible', 'Target type'], second: ['Second type de la cible', 'Second target type'] }
    return matchupKeys(ui.moves).map((k) => key(k.box, `${rows[k.row][0]} ${k.by < 0 ? '<' : '>'}`, `${rows[k.row][1]} ${k.by < 0 ? '<' : '>'}`, { moves: k.next }))
  }
  if (app === 'affinity') {
    const names = { left: ['Changer à gauche', 'Change left'], check: ['Tester les affinités', 'Check affinity'], right: ['Changer à droite', 'Change right'] }
    return affinityKeys(s, ui.affinity).map((k) => key(k.box, names[k.id][0], names[k.id][1], { affinity: k.next }))
  }
  // amitié : on touche l'écran, découpé en 4 x 3 cases
  if (app === 'friend')
    return Array.from({ length: 12 }, (_, i) => {
      const box = { x: VIEW.x + 48 * (i % 4), y: VIEW.y + 53 * (i >> 2), w: 48, h: 53 }
      return key(box, 'Toucher ici', 'Tap here', { touch: { x: box.x + 24, y: box.y + 26 } })
    })
  return []
}

export function watchScreen(art: WatchArt, app: WatchApp, s: WatchState, ui: WatchUi = WATCH_UI): Img {
  const screen = cut(art.screens[app], 0, 0, 256, 192)
  if (app === 'clock') clockDigits(s).forEach((d, i) => blit(screen, art.digits[d], CLOCK_X[i] * 8, 56))
  if (app === 'steps') {
    digitsOf(Math.min(WATCH_MAX_STEPS, s.steps), 5).forEach((d, i) => small(screen, art, d, 80 + 16 * i, 64))
    blit(screen, art.reset.img, 114 + art.reset.x, 128 + art.reset.y)
  }
  if (app === 'calc') drawCalc(screen, art, ui.calc)
  drawWatchMore(screen, art, app, s)
  if (app === 'dowsing') drawDowsing(screen, art, s, ui.ping)
  if (app === 'map') drawMap(screen, art, s, ui.held)
  if (app === 'berry') drawBerries(screen, art, s)
  if (app === 'friend') drawFriends(screen, art, s, ui.touch)
  if (app === 'daycare') drawDaycare(screen, art, s)
  if (app === 'history') drawHistory(screen, art, s)
  if (app === 'moves') drawMatchup(screen, art, ui.moves)
  if (app === 'affinity') drawAffinity(screen, art, s, ui.affinity)
  if (app === 'party')
    s.data.party.slice(0, 6).forEach((m, i) => {
      const [x, y] = BARS[i]
      fill(screen, x - 2, y - 2, 68, 12, art.dark)
      fill(screen, x, y, 64, 8, art.back)
      if (!m.egg && m.hp > 0 && m.max > 0) fill(screen, x, y, Math.max(1, Math.floor((m.hp * 64) / m.max)), 8, art.ink)
      const img = s.icon(m.egg ? 0 : m.dex)
      if (img) blit(screen, img, MONS[i][0] - 16, MONS[i][1] - 16)
    })
  const out = framed(art, WATCH_W, WATCH_H)
  blit(out, cut(screen, VIEW.x, VIEW.y, VIEW.w, VIEW.h), EDGE, EDGE)
  fill(out, EDGE, BAR_Y, VIEW.w, BAR_H, art.back)
  fill(out, EDGE, BAR_Y, VIEW.w, 2, art.dark)
  for (const x of [WATCH_HITS.prev.x + WATCH_HITS.prev.w, WATCH_HITS.next.x - 2]) fill(out, x, BAR_Y, 2, BAR_H, art.dark)
  arrow(out, WATCH_HITS.prev, 'left', art.dark)
  arrow(out, WATCH_HITS.next, 'right', art.dark)
  return out
}

/** Montre rangée : l'heure seule, collée au coin. */
export function watchTab(art: WatchArt, s: WatchState): Img {
  const out = framed(art, WATCH_TAB.w, WATCH_TAB.h)
  clockDigits(s).forEach((d, i) => small(out, art, d, [14, 30, 62, 78][i], 17))
  fill(out, 44, 11, 4, 4, art.dark)
  fill(out, 44, 20, 4, 4, art.dark)
  return out
}
