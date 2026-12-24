// Croque-Baies : règles du jeu, pures et sans hasard caché (l'hôte fait tourner la partie à 60 images par seconde).
// Les tables (baies, secousses, seuils) viennent de la ROM (CrushRules).
import type { CrushRules } from './berryCrushTypes'

export const CRUSH_MIN = 2
export const CRUSH_MAX = 4
export const CRUSH_MAX_TIME = 10 * 60 * 60 // images
export const CRUSH_DEPTH = 32 // le couvercle est au fond
const SYNC_BONUS = [0, 1, 2, 3, 5]

export interface CrushSim {
  n: number
  items: number[]
  target: number // appuis demandés (somme des baies)
  total: number // appuis comptés, bonus d'ensemble compris
  powder: number // poudre des baies
  depth: number
  timer: number
  done: '' | 'win' | 'time'
  presses: number[]
  synced: number[]
  held: number[] // images passées bouton enfoncé
  streak: number[]
  bestStreak: number[]
  interval: number[]
  lastPress: number[]
  bigCount: number
  bigChecks: number
  bigSparkles: number
  big: boolean
  sparkCount: number
  sparkle: number // 0 à 4
}

export interface CrushFrame {
  hit: number // bits des joueurs qui viennent d'appuyer
  sync: boolean // à plusieurs en même temps
}

export const berryIndex = (item: number, count: number): number => {
  const i = item - 133
  return i >= 0 && i < count ? i : 0
}

export function newCrush(rules: CrushRules, items: number[]): CrushSim {
  const data = items.map((i) => rules.berries[berryIndex(i, rules.berries.length)])
  const zero = (): number[] => items.map(() => 0)
  return {
    n: items.length,
    items: [...items],
    target: data.reduce((s, b) => s + b.difficulty, 0),
    total: 0,
    powder: data.reduce((s, b) => s + b.powder, 0),
    depth: 0,
    timer: 0,
    done: '',
    presses: zero(),
    synced: zero(),
    held: zero(),
    streak: zero(),
    bestStreak: zero(),
    interval: items.map(() => 1),
    lastPress: zero(),
    bigCount: 0,
    bigChecks: -1,
    bigSparkles: 0,
    big: false,
    sparkCount: 0,
    sparkle: 0
  }
}

// Une image : pressed = a appuyé à cette image, down = bouton tenu.
export function stepCrush(s: CrushSim, rules: CrushRules, pressed: boolean[], down: boolean[]): CrushFrame {
  const none = { hit: 0, sync: false }
  if (s.done) return none
  const who: number[] = []
  for (let i = 0; i < s.n; i++) {
    if (down[i] && s.held[i] < s.timer) s.held[i]++
    if (!pressed[i]) continue
    who.push(i)
    s.presses[i]++
    const diff = (s.timer - s.lastPress[i]) & 0xffff
    if (diff >= s.interval[i] - 1 && diff <= s.interval[i] + 1) {
      s.streak[i]++
      if (s.streak[i] > s.bestStreak[i]) s.bestStreak[i] = s.streak[i]
    } else s.streak[i] = 0
    s.interval[i] = diff
    s.lastPress[i] = s.timer
  }
  if (who.length > 1) for (const i of who) s.synced[i]++
  if (who.length) {
    s.bigCount += who.length
    const worth = who.length + SYNC_BONUS[who.length - 1]
    s.sparkCount += worth
    s.total += worth
    if (s.total < s.target) s.depth = Math.floor((s.total * CRUSH_DEPTH) / s.target) & 0xff
    else {
      s.depth = CRUSH_DEPTH
      s.done = 'win'
    }
  }
  const row = Math.max(0, Math.min(3, s.n - 2))
  if (s.timer % 30 === 0) {
    s.big = s.bigCount > rules.big[row]
    if (s.big) s.bigSparkles++
    s.bigCount = 0
    s.bigChecks++
  }
  if (s.timer % 15 === 0) {
    // comme le jeu (son défaut compris) : entre le 2e et le 4e seuil, la quantité ne change pas
    const t = rules.sparkle[row]
    if (s.sparkCount < t[0]) s.sparkle = 0
    else if (s.sparkCount < t[1]) s.sparkle = 1
    else if (s.sparkCount >= t[3]) s.sparkle = 4
    s.sparkCount = 0
  }
  s.timer++
  if (!s.done && s.timer >= CRUSH_MAX_TIME) {
    s.timer = CRUSH_MAX_TIME
    s.done = 'time'
  }
  return { hit: who.reduce((m, i) => m | (1 << i), 0), sync: who.length > 1 }
}

export type CrushPage = 0 | 1 | 2 // régularité, ensemble, puissance
export interface CrushResults {
  win: boolean
  time: number // images
  items: number[]
  powder: number
  silk: number // %
  speed: number // appuis par seconde, en 256es
  page: CrushPage
  presses: number[]
  stats: number[] // en 16es de %
}

export function crushResults(s: CrushSim, page: CrushPage): CrushResults {
  const win = s.done === 'win'
  const silk = (s.bigChecks > 0 ? Math.floor((s.bigSparkles * 50 * 256) / s.bigChecks / 256) + 50 : 50) & 0x7f
  const powder = win ? Math.floor((s.powder * s.n * Math.floor((silk * 256) / 100)) / 256) : 0
  const secs = Math.floor((s.timer * 256) / 60)
  const speed = secs ? Math.floor((s.total * 256 * 256) / secs) & 0xffff : 0
  const q4 = (num: number, den: number): number => (den ? Math.floor((num * 100 * 256) / den) >> 4 : 0)
  const stats = s.presses.map((p, i) => {
    if (!p) return 0
    if (page === 0) return q4(s.bestStreak[i], p)
    if (page === 1) return q4(s.synced[i], p)
    return s.held[i] >= s.timer ? 100 * 16 : q4(Math.min(s.held[i], s.timer), s.timer)
  })
  return { win, time: s.timer, items: [...s.items], powder, silk, speed, page, presses: [...s.presses], stats }
}

// Classement décroissant ; les ex æquo gardent le même numéro.
export function crushRanking(values: number[]): { player: number; rank: number; value: number }[] {
  const sorted = values.map((value, player) => ({ value, player })).sort((a, b) => b.value - a.value)
  let rank = 0
  return sorted.map((e, i) => {
    if (i && e.value !== sorted[i - 1].value) rank = i
    return { ...e, rank }
  })
}

const two = (n: number): string => String(n).padStart(2, '0')
// Partie décimale d'un nombre en 256es, à deux chiffres (comme le jeu).
export const frac256 = (low: number): string => two(Math.floor(((low & 255) * 390625) / 1000000))
export const statText = (v: number): { whole: number; frac: string } => ({ whole: v >> 4, frac: two(Math.floor(((v & 15) * 6250000) / 1000000)) })
export const speedText = (v: number): { whole: number; frac: string } => ({ whole: v >> 8, frac: frac256(v) })
export function timeParts(frames: number): { min: number; sec: string; frac: string } {
  return { min: Math.floor(frames / 3600), sec: two(Math.floor((frames % 3600) / 60)), frac: frac256((frames % 60) * 4) }
}
