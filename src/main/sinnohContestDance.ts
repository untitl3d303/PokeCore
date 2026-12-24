// Danse d'un concours de Platine côté jeu : le jeu note les pas du joueur, joue les adversaires et refuse les
// pas impossibles (mauvaise moitié, hors du tour, trop nombreux, en double). Rien n'est écrit dans la partie.
import type { Rng } from '@shared/sinnohContest'
import { beatMs, dancePoints, danceOrder, judgeStep, npcFollowSteps, npcLeaderSteps, turnMs, type DanceSong, type JudgedStep } from '@shared/sinnohContestDance'
import type { DanceTurnView } from '@shared/sinnohContestDanceShow'
import type { Show } from './sinnohContestShow'

export const DANCE_TURNS = 4

export interface DanceRun {
  song: DanceSong
  layout: number
  turn: number // tour en cours ; -1 avant le premier
  order: number[]
  steps: JudgedStep[][]
  totals: number[] // tours finis
  half: boolean // la moitié du meneur est close
  last: number // moment du dernier pas accepté du joueur
}

export const newDance = (song: DanceSong, layout: number): DanceRun => ({ song, layout, turn: -1, order: [], steps: [[], [], [], []], totals: [0, 0, 0, 0], half: false, last: -1 })

const view = (r: DanceRun): DanceTurnView => ({ order: r.order, steps: r.steps.map((s, i) => (i === 0 ? [] : s)) })

function followers(show: Show, r: DanceRun, rng: Rng): void {
  const [leader, ...rest] = r.order
  for (const who of rest) {
    if (who === 0) continue
    const mine = npcFollowSteps(r.steps[leader], r.song, r.layout, show.rank, show.entrants[who].skill, rng)
    r.steps[who] = mine.map((s) => judgeStep(s, r.song, r.layout, r.steps[leader]))
  }
  r.half = true
}

const close = (r: DanceRun): void => {
  r.totals = r.totals.map((t, i) => t + dancePoints(r.steps[i]))
  r.steps = [[], [], [], []]
}

/** Commence le tour `turn`, dans l'ordre ; null sinon. */
export function danceTurn(show: Show, r: DanceRun, turn: number, rng: Rng): DanceTurnView | null {
  if (turn !== r.turn + 1 || turn >= DANCE_TURNS) return null
  if (r.turn >= 0) {
    if (!r.half) followers(show, r, rng)
    close(r)
  }
  r.turn = turn
  r.order = danceOrder(turn)
  r.half = false
  r.last = -1
  const leader = r.order[0]
  if (leader !== 0) {
    r.steps[leader] = npcLeaderSteps(r.song, r.layout, show.rank, show.entrants[leader].skill, rng).map((s) => judgeStep(s, r.song, r.layout))
    followers(show, r, rng)
  }
  return view(r)
}

/** Un pas du joueur ; null s'il est ignoré. */
export function danceStep(r: DanceRun, turn: number, at: number, dir: number): JudgedStep | null {
  if (turn !== r.turn || turn < 0 || !Number.isFinite(at) || ![0, 1, 2, 3].includes(dir)) return null
  const lead = r.order[0] === 0
  const half = turnMs(r.song, r.layout) / 2
  const margin = beatMs(r.song) / 4
  const from = lead ? 0 : half
  const to = (lead ? half : half * 2) - margin
  if (at < from || at >= to || at <= r.last || (lead && r.half) || r.steps[0].length >= r.song.steps) return null
  const step = judgeStep({ at, dir }, r.song, r.layout, lead ? undefined : r.steps[r.order[0]])
  if (r.steps[0].some((s) => s.slot === step.slot)) return null
  r.last = at
  r.steps[0].push(step)
  return step
}

/** Le meneur a fini : les suiveurs adverses du joueur préparent leur copie. */
export function danceHalf(show: Show, r: DanceRun, turn: number, rng: Rng): DanceTurnView | null {
  if (turn !== r.turn || turn < 0) return null
  if (!r.half) followers(show, r, rng)
  return view(r)
}

/** Notes des quatre participants, joueur en premier ; seulement après le dernier tour. */
export function danceNotes(show: Show, r: DanceRun, rng: Rng): number[] | null {
  if (r.turn !== DANCE_TURNS - 1) return null
  if (!r.half) followers(show, r, rng)
  return r.totals.map((t, i) => t + dancePoints(r.steps[i]))
}
