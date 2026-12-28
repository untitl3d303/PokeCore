// Montre de Sinnoh, applis en plus (compteur, pièce, bloc-notes, dessin, calendrier, roulette, minuteur, couleur,
// recherche en liaison) : ce qu'elles retiennent, ce qu'un toucher et le temps font. Code pur.
// Les durées, vitesses et zones tactiles sont « supposées » (vues seulement dans la décompilation).
import type { WatchApp } from './sinnohWatchApps'

export const CANVAS_W = 160 // bloc-notes et roulette, posés en (16, 16)
export const CANVAS_H = 152
export const DOT_W = 24
export const DOT_H = 20
const TURN = 0x10000
export const COIN_REST = 144
const SPIN_MAX = 12288
const SPIN_SLOW = 6656
const RING_EVERY = 500
const LINK_SEARCH = 3000
const LINK_SHOWN = 5000

export interface WatchPrefs { color?: number; marks?: string[]; dots?: string }
export interface Kitchen { digits: number[]; mode: 'edit' | 'run' | 'pause' | 'ring'; left: number; at: number }
export interface WatchMore {
  counter: number
  pressed: boolean
  coin: { y: number; speed: number; flying: boolean; heads: boolean; t: number }
  memo: Uint8Array
  eraser: boolean
  wheel: Uint8Array
  spin: { angle: number; speed: number; mode: 'draw' | 'spin' | 'stop' }
  last: { x: number; y: number } | null
  kitchen: Kitchen
  link: { from: number; t: number } | null
}
export const watchMoreStart = (): WatchMore => ({
  counter: 0,
  pressed: false,
  coin: { y: COIN_REST, speed: 0, flying: false, heads: true, t: 0 },
  memo: new Uint8Array(CANVAS_W * CANVAS_H),
  eraser: false,
  wheel: new Uint8Array(CANVAS_W * CANVAS_H),
  spin: { angle: 0, speed: 0, mode: 'draw' },
  last: null,
  kitchen: { digits: [0, 0, 0, 0], mode: 'edit', left: 0, at: 0 },
  link: null
})

/** Numéros libres du son de Sinnoh (shared/gen4Songs, GEN4_ALIAS). */
export const WATCH_SE = { key: 909, beep: 910, toss: 911, land: 912, ring: 913 } as const

export interface WatchStep { more: WatchMore; prefs?: WatchPrefs; se?: number }
export type TouchPhase = 'down' | 'move' | 'up'
interface Point { x: number; y: number }

export const MORE_APPS: readonly WatchApp[] = ['memo', 'counter', 'link', 'coin', 'calendar', 'dotart', 'roulette', 'kitchen', 'color']

const inside = (p: Point, x0: number, y0: number, x1: number, y1: number): boolean => p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1

/** Trait entre deux touchers, en carrés de `size` pixels. */
function stroke(src: Uint8Array, a: Point, b: Point, size: number, value: number): Uint8Array {
  const out = src.slice()
  const n = Math.max(1, Math.abs(b.x - a.x), Math.abs(b.y - a.y))
  for (let i = 0; i <= n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n) - 16
    const y = Math.round(a.y + ((b.y - a.y) * i) / n) - 16
    for (let j = 0; j < size; j++)
      for (let k = 0; k < size; k++)
        if (x + k >= 0 && x + k < CANVAS_W && y + j >= 0 && y + j < CANVAS_H) out[(y + j) * CANVAS_W + x + k] = value
  }
  return out
}

/** Jours du mois : position de la première case (dimanche = 0) et nombre de jours. */
export const monthShape = (d: Date): { first: number; days: number } => ({
  first: new Date(d.getFullYear(), d.getMonth(), 1).getDay(),
  days: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
})

export const dotsOf = (prefs: WatchPrefs): number[] => Array.from({ length: DOT_W * DOT_H }, (_, i) => Number(prefs.dots?.[i] ?? 0) % 4)

/** Secondes encore à courir. */
export const kitchenLeft = (k: Kitchen, now: number): number => (k.mode === 'run' ? Math.max(0, k.left - Math.floor((now - k.at) / 1000)) : k.left)
const secondsOf = (d: number[]): number => (d[0] * 10 + d[1]) * 60 + d[2] * 10 + d[3]

function kitchenTouch(m: WatchMore, p: Point, now: number): WatchStep {
  const k = m.kitchen
  const set = (next: Partial<Kitchen>, se: number = WATCH_SE.key): WatchStep => ({ more: { ...m, kitchen: { ...k, ...next } }, se })
  if (inside(p, 16, 144, 80, 176)) {
    // départ, ou reprise
    const left = k.mode === 'edit' ? secondsOf(k.digits) : k.left
    if (k.mode === 'run' || k.mode === 'ring' || left <= 0) return { more: m, se: WATCH_SE.beep }
    return set({ mode: 'run', left, at: now })
  }
  if (inside(p, 80, 144, 144, 176)) {
    if (k.mode !== 'run' && k.mode !== 'ring') return { more: m, se: WATCH_SE.beep }
    return set({ mode: 'pause', left: kitchenLeft(k, now) })
  }
  if (inside(p, 144, 144, 208, 176)) return set({ mode: 'edit', left: 0, digits: [0, 0, 0, 0] })
  if (k.mode !== 'edit') return { more: m }
  const x = [72, 88, 120, 136].findIndex((left) => p.x >= left && p.x < left + 16)
  const by = p.y >= 80 && p.y < 96 ? 1 : p.y >= 128 && p.y < 144 ? -1 : 0
  if (x < 0 || !by) return { more: m }
  const max = x % 2 ? 10 : 6 // dizaines : 0 à 5
  return set({ digits: k.digits.map((d, i) => (i === x ? (d + by + max) % max : d)) })
}

export function watchTouch(app: WatchApp, m: WatchMore, prefs: WatchPrefs, p: Point, phase: TouchPhase, now: number, random: () => number = Math.random): WatchStep {
  if (app === 'counter') {
    if (phase === 'up') return { more: { ...m, pressed: false } }
    if (phase !== 'down' || !inside(p, 82, 100, 146, 156)) return { more: m }
    return { more: { ...m, pressed: true, counter: (m.counter + 1) % 10000 }, se: WATCH_SE.key }
  }
  if (app === 'memo') {
    if (phase === 'up') return { more: { ...m, last: null } }
    if (phase === 'down' && inside(p, 180, 24, 204, 88)) return { more: { ...m, eraser: true }, se: WATCH_SE.key }
    if (phase === 'down' && inside(p, 180, 104, 204, 168)) return { more: { ...m, eraser: false }, se: WATCH_SE.key }
    const from = phase === 'down' ? p : m.last
    if (!from) return { more: m }
    return { more: { ...m, memo: stroke(m.memo, from, p, m.eraser ? 8 : 2, m.eraser ? 0 : 1), last: p } }
  }
  if (app === 'roulette') {
    if (phase === 'up') return { more: { ...m, last: null } }
    if (phase === 'down' && p.x >= 167) {
      const go = m.spin.mode
      if (p.y >= 34 && p.y < 66)
        return go === 'draw' ? { more: { ...m, spin: { ...m.spin, mode: 'spin', speed: 0 } }, se: WATCH_SE.key } : { more: m, se: WATCH_SE.beep }
      if (p.y >= 80 && p.y < 112)
        return go === 'spin'
          ? { more: { ...m, spin: { ...m.spin, mode: 'stop', speed: Math.min(SPIN_SLOW, m.spin.speed) + Math.floor(random() * 8) * 80 } }, se: WATCH_SE.key }
          : { more: m, se: WATCH_SE.beep }
      if (p.y >= 126 && p.y < 158)
        return go === 'draw' ? { more: { ...m, wheel: new Uint8Array(CANVAS_W * CANVAS_H) }, se: WATCH_SE.key } : { more: m, se: WATCH_SE.beep }
      return { more: m }
    }
    if (m.spin.mode !== 'draw') return { more: m }
    const from = phase === 'down' ? p : m.last
    if (!from) return { more: m }
    return { more: { ...m, wheel: stroke(m.wheel, from, p, 2, 1), last: p } }
  }
  if (phase !== 'down') return { more: m }
  if (app === 'coin') {
    if (m.coin.flying) return { more: m }
    return { more: { ...m, coin: { y: COIN_REST, speed: -10.5, flying: true, heads: random() < 0.5, t: 0 } }, se: WATCH_SE.toss }
  }
  if (app === 'kitchen') return kitchenTouch(m, p, now)
  if (app === 'link') return m.link ? { more: m } : { more: { ...m, link: { from: now, t: 0 } }, se: WATCH_SE.key }
  if (app === 'color') {
    const color = Math.floor((p.x - 48) / 16)
    if (color < 0 || color > 7 || p.y < 132 || p.y >= 164 || color === (prefs.color ?? 0)) return { more: m }
    return { more: m, prefs: { color }, se: WATCH_SE.key }
  }
  if (app === 'dotart') {
    const x = (p.x - 16) >> 3
    const y = (p.y - 16) >> 3
    if (x < 0 || y < 0 || x >= DOT_W || y >= DOT_H) return { more: m }
    const dots = dotsOf(prefs)
    dots[y * DOT_W + x] = (dots[y * DOT_W + x] + 1) % 4
    return { more: m, prefs: { dots: dots.join('') } }
  }
  if (app === 'calendar') {
    const d = new Date(now)
    const col = Math.floor((p.x - 32) / 24)
    const row = Math.floor((p.y - 40) / 24)
    const { first, days } = monthShape(d)
    const day = row * 7 + col - first + 1
    if (col < 0 || col > 6 || row < 0 || day < 1 || day > days) return { more: m }
    const id = `${d.getMonth() + 1}-${day}`
    const marks = prefs.marks ?? []
    return { more: m, prefs: { marks: marks.includes(id) ? marks.filter((x) => x !== id) : [...marks, id] }, se: WATCH_SE.key }
  }
  return { more: m }
}

/** Un temps d'écran (deux images de la console) ; même objet rendu quand rien ne bouge. */
export function watchTick(app: WatchApp, m: WatchMore, now: number): WatchStep {
  if (app === 'coin' && m.coin.flying) {
    let { y, speed, t } = m.coin
    let se: number | undefined
    let flying = true
    for (let i = 0; i < 2 && flying; i++) {
      speed += 0.6875
      y += speed
      t++
      if (speed > 0 && y >= COIN_REST) {
        y = COIN_REST
        se = WATCH_SE.land
        speed = -speed / 2 // rebond
        if (speed >= -2) flying = false
      }
    }
    return { more: { ...m, coin: { ...m.coin, y, speed, t, flying } }, se }
  }
  if (app === 'roulette' && m.spin.mode !== 'draw') {
    let { angle, speed } = m.spin
    let mode: WatchMore['spin']['mode'] = m.spin.mode
    for (let i = 0; i < 2 && mode !== 'draw'; i++) {
      if (mode === 'spin') speed = Math.min(SPIN_MAX, speed + 336)
      else speed -= 80
      if (speed <= 0) {
        speed = 0
        mode = 'draw'
      }
      angle = (angle + speed) % TURN
    }
    return { more: { ...m, spin: { angle, speed, mode } } }
  }
  if (app === 'kitchen' && m.kitchen.mode === 'run' && kitchenLeft(m.kitchen, now) <= 0)
    return { more: { ...m, kitchen: { ...m.kitchen, mode: 'ring', left: 0, at: now } }, se: WATCH_SE.ring }
  if (app === 'kitchen' && m.kitchen.mode === 'ring' && now - m.kitchen.at >= RING_EVERY)
    return { more: { ...m, kitchen: { ...m.kitchen, at: now } }, se: WATCH_SE.ring }
  // le compte à rebours change d'image chaque seconde
  if (app === 'kitchen' && m.kitchen.mode === 'run') return { more: { ...m } }
  if (app === 'link' && m.link) {
    const t = now - m.link.from
    if (t >= LINK_SEARCH + LINK_SHOWN) return { more: { ...m, link: null } }
    return { more: { ...m, link: { ...m.link, t } }, se: m.link.t < LINK_SEARCH && t >= LINK_SEARCH ? WATCH_SE.beep : undefined }
  }
  return { more: m }
}
export const LINK_SEARCH_MS = LINK_SEARCH
