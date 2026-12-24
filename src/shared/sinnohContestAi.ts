// Choix des adversaires à l'épreuve des capacités : des règles lues dans la ROM notent leurs attaques et les juges.
import type { ContestRank, ContestType, Rng } from './sinnohContest'
import { canUse, type ActingChoice, type ActingMove, type ActingState } from './sinnohContestActing'

export interface AiRule { turn: number; cond: number; target: number; mode: number; score: number[] }

const TYPE_MOVES = 0xf0 // cible : les attaques de la catégorie du concours
const BIG_MOVES = 0xf1 // cible : les attaques d'au moins deux cœurs
const AVOID = [230, 128, 51, 0] // chances sur 256, par rang, d'éviter le juge du joueur quand rien ne départage

type Mask = [boolean, boolean, boolean]
const NONE: Mask = [false, false, false]
const ALL: Mask = [true, true, true]

/** null = condition fausse ; sinon les juges désignés. */
function condition(n: number, s: ActingState, who: number, moves: ActingMove[], type: number): Mask | null {
  const yes = (b: boolean): Mask | null => (b ? NONE : null)
  const has = (effect: number): Mask | null => yes(moves.some((m) => m.effect === effect))
  const ofType = moves.some((m) => m.type === type)
  const judges = (f: (v: number) => boolean, count?: number): Mask | null => {
    const m = s.voltage.map(f) as Mask
    const k = m.filter(Boolean).length
    return (count === undefined ? k > 0 : k === count) ? m : null
  }
  const lowest = s.totals.every((t) => s.totals[who] <= t)
  switch (n) {
    case 1: return yes(s.turn === 4)
    case 2: return yes(!!s.usedCarry[who])
    case 3: return has(5)
    case 4: return has(9)
    case 5: return has(12)
    case 6: return has(15)
    case 7: return has(17)
    case 8: return has(18)
    case 9: return has(19)
    case 10: return has(20)
    case 11: return has(21)
    case 12: return yes(lowest)
    case 13: return yes(s.turn === 4 && lowest)
    case 14: return yes(moves.some((m) => m.effect === 4 && m.type === type))
    case 15: return yes(ofType)
    case 16: case 28: return ofType ? judges((v) => v === 40) : null
    case 17: return ofType ? judges((v) => v === 30) : null
    case 18: return has(8)
    case 19: return has(13)
    case 20: return judges((v) => v === 40)
    case 21: return judges((v) => v === 30)
    case 22: return judges((v) => v <= 10)
    case 23: return s.voltage.every((v) => v >= 20) ? ALL : null
    case 24: return s.voltage.every((v) => v <= 20) ? ALL : null
    case 25: return judges((v) => v <= 20, 1)
    case 26: return judges((v) => v === 40, 2)
    case 27: return judges((v) => v === 0, 1)
  }
  return null
}

export function aiChoice(rules: AiRule[], s: ActingState, who: number, known: ActingMove[], type: ContestType, rank: ContestRank, skill: number, playerJudge: number, rng: Rng): ActingChoice {
  const usable = known.filter((m) => canUse(s, who, m.id))
  const moves = usable.length ? usable : known.filter((m) => m.id)
  const place = s.order.indexOf(who) + 1
  const points = moves.map(() => 0)
  const judge = moves.map(() => [0, 0, 0])
  for (const r of rules) {
    if (r.turn !== place) continue
    const found = condition(r.cond, s, who, moves, type)
    if (!found) continue
    // mode 0 : pas de juge ; 1 : les juges trouvés ; 2 et 3 : les autres
    const mask = r.mode === 0 ? NONE : r.mode === 1 ? found : (found.map((b) => !b) as Mask)
    const v = r.score[skill] + (skill ? r.score[0] : 0)
    moves.forEach((m, i) => {
      const hit = r.target === TYPE_MOVES ? m.type === type : r.target === BIG_MOVES ? m.points >= 20 : m.effect === r.target
      if (!hit) return
      points[i] += v
      mask.forEach((on, j) => { if (on) judge[i][j] += v })
    })
  }
  const tie = moves.map(() => rng())
  let best = 0
  for (let i = 1; i < moves.length; i++) if (points[i] > points[best] || (points[i] === points[best] && tie[i] > tie[best])) best = i
  const scores = [...judge[best]]
  if (scores.every((v) => !v) && (rng() & 0xff) < AVOID[rank]) scores[playerJudge] -= 100
  const tj = [rng(), rng(), rng()]
  let j = 0
  for (let i = 1; i < 3; i++) if (scores[i] > scores[j] || (scores[i] === scores[j] && tj[i] > tj[j])) j = i
  return { move: moves[best], judge: j }
}
