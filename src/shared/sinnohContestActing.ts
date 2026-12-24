// Épreuve des capacités : quatre tours. Chacun choisit une attaque et un juge ; cœurs, ferveur, effets, ordre.
// Valeurs en « dixièmes » comme le jeu : 10 = un cœur, ferveur 0 à 50.
import type { ContestType, Rng } from './sinnohContest'
import { ACTING_EFFECTS, effectTiming, voltageChange, type OrderClaim, type RoundSlot, type TurnState } from './sinnohContestEffects'

export { voltageChange }
export const ACTING_TURNS = 4
const VOLTAGE_MAX = 50
const SPECIAL_JUDGE = 1 // celui du milieu : ferveur pleine plus payante

export interface ActingMove { id: number; effect: number; type: number; points: number }
export interface ActingChoice { move: ActingMove; judge: number }

export interface ActingState {
  turn: number
  order: number[] // qui passe, dans l'ordre
  voltage: number[] // par juge
  totals: number[] // par concurrent
  lastMove: number[]
  reuse: number[] // attaque qu'on a le droit de rejouer (0 : aucune)
  carry: number[] // effet « score doublé au tour suivant » en attente
  usedCarry: number[] // celui qui jouait au dernier tour
}

export const newActing = (order: number[]): ActingState => ({
  turn: 0, order: [...order], voltage: [0, 0, 0], totals: [0, 0, 0, 0], lastMove: [0, 0, 0, 0], reuse: [0, 0, 0, 0], carry: [0, 0, 0, 0], usedCarry: [0, 0, 0, 0]
})

/** Une attaque ne se rejoue pas deux tours de suite, sauf effet spécial. */
export const canUse = (s: ActingState, who: number, move: number): boolean => !!move && (move !== s.lastMove[who] || s.reuse[who] === move)

export type ActingEvent =
  | { kind: 'appeal'; who: number; hearts: number }
  | { kind: 'effect'; who: number; effect: number; hearts: number }
  | { kind: 'voltage'; who: number; judge: number; change: number; level: number; bonus: number }
  | { kind: 'judge'; who: number; judge: number; hearts: number }

const JUDGE_BONUS = [30, 20, 10, 0] // selon le nombre d'autres concurrents sur le même juge

export function playTurn(state: ActingState, choices: ActingChoice[], type: ContestType, rng: Rng): { state: ActingState; events: ActingEvent[] } {
  const slots: RoundSlot[] = choices.map((c, who) => ({
    ...c.move, move: c.move.id, moveType: c.move.type, judge: c.judge, base: c.move.points,
    same: choices.filter((o) => o.judge === c.judge).length - 1,
    total: 0, snapshot: 0, maxBonus: 0, noUp: false, noDown: false, claim: null, doubled: 0, again: 0, who
  }))
  const t: TurnState = { type, order: state.order, voltage: [...state.voltage], before: [...state.voltage], slots, lastMove: state.lastMove, rng }
  const events: ActingEvent[] = []
  const run = (who: number, pos: number): void => {
    const s = slots[who]
    const gain = ACTING_EFFECTS[s.effect]?.(t, s, pos) ?? null
    if (gain === null) return
    s.total += gain
    events.push({ kind: 'effect', who, effect: s.effect, hearts: gain / 10 })
  }
  state.order.forEach((who, pos) => {
    const s = slots[who]
    t.before = [...t.voltage]
    s.total = s.base
    events.push({ kind: 'appeal', who, hearts: s.base / 10 })
    if (effectTiming(s.effect) === 'now') run(who, pos)
    if (state.carry[who]) { events.push({ kind: 'effect', who, effect: state.carry[who], hearts: s.total / 10 }); s.total *= 2 }
    // la ferveur du juge
    let change = voltageChange(type, s.moveType)
    if (change > 0 && !s.noUp) t.voltage[s.judge] = Math.min(VOLTAGE_MAX, t.voltage[s.judge] + change)
    else if (change < 0 && !s.noDown && t.voltage[s.judge] > 0) t.voltage[s.judge] = Math.max(0, t.voltage[s.judge] + change)
    else change = 0
    const level = t.voltage[s.judge]
    if (level >= VOLTAGE_MAX) s.maxBonus = s.judge === SPECIAL_JUDGE ? 80 : 50
    s.total += s.maxBonus
    events.push({ kind: 'voltage', who, judge: s.judge, change: change / 10, level: level / 10, bonus: s.maxBonus / 10 })
    if (level >= VOLTAGE_MAX) t.voltage[s.judge] = 0
  })
  // primes des juges, puis les effets qui attendent de savoir qui a choisi qui
  for (const who of state.order) {
    const s = slots[who]
    s.total += JUDGE_BONUS[s.same]
    events.push({ kind: 'judge', who, judge: s.judge, hearts: JUDGE_BONUS[s.same] / 10 })
  }
  state.order.forEach((who, pos) => { if (effectTiming(slots[who].effect) === 'judges') run(who, pos) })
  for (const s of slots) s.snapshot = s.total
  state.order.forEach((who, pos) => { if (effectTiming(slots[who].effect) === 'last') run(who, pos) })
  return {
    state: {
      turn: state.turn + 1,
      order: nextOrder(state.order, slots.map((s) => s.total), slots.map((s) => s.claim)),
      voltage: t.voltage,
      totals: state.totals.map((v, i) => v + slots[i].total),
      lastMove: slots.map((s) => s.move),
      reuse: slots.map((s) => s.again),
      carry: slots.map((s) => s.doubled),
      usedCarry: state.carry
    },
    events
  }
}

// Le moins bon score passe en premier ; à égalité, celui qui est passé le plus tard. Les effets forcent des places.
const FIRST = [-30000, -29990, -29980, -29970]
const LAST = [30000, 30010, 30020, 30030]
const SHUFFLED = [-10000, -500, 500, 10000]
export function nextOrder(order: number[], scores: number[], claims: OrderClaim[]): number[] {
  const key = (who: number): number => {
    const c = claims[who]
    return c ? (c.kind === 'first' ? FIRST : c.kind === 'last' ? LAST : SHUFFLED)[c.pos] : scores[who]
  }
  return [0, 1, 2, 3].sort((a, b) => key(a) - key(b) || order.indexOf(b) - order.indexOf(a))
}
