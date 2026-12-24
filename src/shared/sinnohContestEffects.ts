// Les 24 effets des capacités de concours. Chaque fonction rend les cœurs gagnés (en dixièmes), ou null si rien ne se passe.
import type { ContestType, Rng } from './sinnohContest'

export type OrderClaim = { kind: 'first' | 'last' | 'random'; pos: number } | null

export interface RoundSlot {
  who: number
  move: number
  moveType: number
  effect: number
  judge: number
  base: number
  same: number // autres concurrents sur le même juge
  total: number
  snapshot: number
  maxBonus: number // ferveur pleine remportée
  noUp: boolean
  noDown: boolean
  claim: OrderClaim // place demandée au tour suivant
  doubled: number // effet qui doublera le tour suivant
  again: number // attaque rejouable au tour suivant
}

export interface TurnState {
  type: ContestType
  order: number[]
  voltage: number[]
  before: number[] // ferveur au moment où le concurrent entre
  slots: RoundSlot[]
  lastMove: number[]
  rng: Rng
}

/** Ferveur d'une attaque : +1 dans la catégorie du concours, 0 pour les deux voisines, -1 pour les deux opposées. */
export const voltageChange = (contest: number, move: number): number => [10, 0, -10, -10, 0][(move - contest + 5) % 5]

export const effectTiming = (effect: number): 'now' | 'judges' | 'last' => (effect === 3 || effect === 6 || effect === 9 ? 'judges' : effect === 23 ? 'last' : 'now')

type Effect = (t: TurnState, s: RoundSlot, pos: number) => number | null

const prev = (t: TurnState, pos: number): RoundSlot | null => (pos > 0 ? t.slots[t.order[pos - 1]] : null)

// « Passe en premier / dernier » : le dernier qui le demande prend le bout, les demandes déjà là reculent d'une place.
function claim(t: TurnState, s: RoundSlot, kind: 'first' | 'last'): number {
  const step = kind === 'first' ? 1 : -1
  const end = kind === 'first' ? 0 : 3
  s.claim = null
  let p = end
  while (p >= 0 && p <= 3 && t.slots.some((o) => o.claim?.pos === p)) p += step
  for (p -= step; (p - end) * step >= 0; p -= step) for (const o of t.slots) if (o.claim?.pos === p) o.claim = { ...o.claim, pos: p + step }
  s.claim = { kind, pos: end }
  return 0
}

const fromPos = (t: TurnState, pos: number, key: 'noUp' | 'noDown'): number => {
  for (const who of t.order.slice(pos)) t.slots[who][key] = true
  return 0
}

export const ACTING_EFFECTS: (Effect | null)[] = [
  null,
  (t, s) => claim(t, s, 'first'), // 1 : passe en premier
  (t, s) => claim(t, s, 'last'), // 2 : passe en dernier
  (_t, s) => s.same * 20, // 3 : +2 par concurrent sur le même juge
  (t, s) => (voltageChange(t.type, s.moveType) > 0 && !s.noUp ? 20 : null), // 4 : +2 si la ferveur monte
  null, // 5 : action basique
  (_t, s) => (s.same === 0 ? 30 : null), // 6 : +3 si seul sur son juge
  (t, s) => (s.move !== t.lastMove[s.who] ? ((s.again = s.move), 0) : null), // 7 : rejouable au tour suivant
  (t, s) => t.before[s.judge], // 8 : ajoute la ferveur du juge
  (_t, s) => (s.same === 3 ? 150 : null), // 9 : +15 si tous sur le même juge
  (t, s) => { // 10 : baisse la ferveur de tous les juges
    if (s.noDown || t.voltage.every((v) => !v)) return null
    t.voltage = t.voltage.map((v) => Math.max(0, v - 10))
    return 0
  },
  (_t, s) => ((s.doubled = s.effect), 0), // 11 : double au tour suivant
  (t, _s, pos) => prev(t, pos)?.maxBonus || null, // 12 : reprend la prime de ferveur du précédent
  (t, _s, pos) => fromPos(t, pos, 'noUp'), // 13 : la ferveur ne monte plus ce tour
  (t) => { // 14 : ordre du tour suivant au hasard
    const free = [0, 1, 2, 3]
    const places = [0, 1, 2, 3].map(() => free.splice(t.rng() % free.length, 1)[0])
    t.slots.forEach((o, i) => (o.claim = { kind: 'random', pos: places.indexOf(i) }))
    return 0
  },
  (_t, s, pos) => (pos === 3 ? s.total : null), // 15 : double au dernier passage
  (t, s) => [40, 30, 20, 10, 0, 0][t.before[s.judge] / 10], // 16 : fort si la ferveur est basse
  (_t, _s, pos) => (pos === 0 ? 20 : null), // 17 : +2 si premier
  (_t, _s, pos) => (pos === 3 ? 20 : null), // 18 : +2 si dernier
  (t, _s, pos) => fromPos(t, pos, 'noDown'), // 19 : la ferveur ne baisse plus ce tour
  (t, s, pos) => { // 20 : +3 si la ferveur monte deux fois de suite
    const p = prev(t, pos)
    if (!p || s.noUp || p.noUp) return null
    return voltageChange(t.type, s.moveType) > 0 && voltageChange(t.type, p.moveType) > 0 ? 30 : null
  },
  (_t, _s, pos) => (pos + 1) * 10, // 21 : d'autant plus fort qu'on passe tard
  (t, _s, pos) => ((prev(t, pos)?.maxBonus ?? 0) >= 50 ? 30 : null), // 22 : +3 après une ferveur pleine
  (t, s) => (t.slots.some((o) => o !== s && o.snapshot < s.snapshot) ? null : 30) // 23 : +3 si dernier au score
]
