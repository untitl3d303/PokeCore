// Danse des concours de Sinnoh : quatre tours, un meneur puis trois suiveurs. Le jeu compte à 30 images par seconde.
// Un tour dure 16 (ou 12) temps : la première moitié au meneur, la seconde aux suiveurs qui le recopient.
import type { ContestRank, Rng } from './sinnohContest'

export interface DanceSong { seq: number; bpm: number; steps: number; windows: number[] } // windows : écarts en images
// at : millisecondes depuis le début du tour ; dir : 0 haut (saut), 1 devant (bas), 2 gauche, 3 droite
export interface DanceStep { at: number; dir: number }

const FPS = 30
export const beatMs = (song: DanceSong): number => 60000 / song.bpm
export const turnBeats = (layout: number): number => (layout === 0 ? 16 : 12)
export const turnMs = (song: DanceSong, layout: number): number => beatMs(song) * turnBeats(layout)
/** Ordre du premier tour : le dernier inscrit mène, le joueur (0) danse en dernier ; puis la file tourne. */
export const danceOrder = (turn: number): number[] => [0, 1, 2, 3].map((i) => 3 - ((turn + i) % 4))

/** Demi-temps le plus proche et écart en images. */
export function nearestHalf(at: number, song: DanceSong): { slot: number; frames: number } {
  const half = beatMs(song) / 2
  const slot = Math.max(0, Math.round(at / half))
  return { slot, frames: Math.round((Math.abs(at - slot * half) * FPS) / 1000) }
}

/** Points d'un écart de temps : 2 (parfait), 1 (bon) ou 0. */
export function stepPoints(errorMs: number, song: DanceSong): 0 | 1 | 2 {
  const f = Math.round((Math.abs(errorMs) * FPS) / 1000)
  const [a, b, c, d] = song.windows
  return f <= a || f <= b ? 2 : f <= c || f <= d ? 1 : 0
}

export interface JudgedStep extends DanceStep { slot: number; points: 0 | 1 | 2; wrong?: true }

/** Note un pas. Un suiveur passe `leader` : il faut un pas du meneur une demi-manche plus tôt, dans le même sens. */
export function judgeStep(step: DanceStep, song: DanceSong, layout: number, leader?: JudgedStep[]): JudgedStep {
  const { slot } = nearestHalf(step.at, song)
  const points = stepPoints(step.at - slot * (beatMs(song) / 2), song)
  if (!leader) return { ...step, slot, points }
  const model = leader.find((l) => l.slot === slot - turnBeats(layout))
  if (!model) return { ...step, slot, points: 0 }
  return points && model.dir !== step.dir ? { ...step, slot, points: 0, wrong: true } : { ...step, slot, points }
}

const msOf = (frames: number): number => (frames * 1000) / FPS
const framesOf = (ms: number): number => Math.round((ms * FPS) / 1000)
const jitter = (rng: Rng, spread: number): number => (rng() % (2 + spread)) - (1 + Math.floor(spread / 2))
const SKILL = [1, 2, 3, 4]
const REPEAT = [90, 40, 0, 0] // chance (%) de refaire le même pas que le précédent

/** Pas d'un adversaire meneur. Aux rangs 2 et 3, il joue aussi sur les contretemps. */
export function npcLeaderSteps(song: DanceSong, layout: number, rank: ContestRank, skill: number, rng: Rng): DanceStep[] {
  const hard = rank >= 2
  const beat = framesOf(beatMs(song))
  const places = hard ? turnBeats(layout) : turnBeats(layout) / 2
  const unit = hard ? beatMs(song) / 2 : beatMs(song)
  const used = new Array<boolean>(places + 1).fill(false)
  let left = Math.min(song.steps, places - 1)
  for (let guard = 0; left > 0 && guard < 1000; guard++) {
    const p = rng() % places
    if (p === 0 || used[p]) continue
    if (hard && (used[p - 1] || used[p + 1] || (p & 1 && (rng() & 0xff) < 128))) continue
    used[p] = true
    left--
  }
  const spread = [SKILL[skill] * 2, SKILL[skill], Math.floor(SKILL[skill] / 2), Math.floor(SKILL[skill] / 3)][rank]
  const max = Math.round(beat / (layout === 0 ? 4 : 6))
  const out: DanceStep[] = []
  let dir = -1
  used.forEach((on, p) => {
    if (!on) return
    const ideal = framesOf(p * unit)
    const at = Math.min(Math.max(0, ideal + jitter(rng, spread)), ideal + max - 1)
    const last = out.length === Math.min(song.steps, places - 1) - 1
    if (dir < 0 || last || REPEAT[rank] <= rng() % 100) dir = rng() % 4
    out.push({ at: msOf(at), dir })
  })
  return out
}

// Sens que chaque niveau d'adversaire recopie le moins bien.
const WEAK = [0, 1, 3, 2]

/** Pas d'un adversaire suiveur, d'après les pas notés du meneur. */
export function npcFollowSteps(leader: JudgedStep[], song: DanceSong, layout: number, rank: ContestRank, skill: number, rng: Rng): DanceStep[] {
  const byRank = (v: number): number => (rank < 2 ? v * 2 : rank === 2 ? v + Math.floor(v / 2) : v)
  const half = beatMs(song) / 2
  return leader.slice(0, song.steps).map((l, i) => {
    const prev = leader[i - 1]
    let slip = l.dir === WEAK[skill] ? 3 : 0
    if (prev && prev.dir !== l.dir) slip += 8
    if (prev && (prev.slot & 1) !== (l.slot & 1)) slip += 2
    if (prev && l.slot - prev.slot >= 8) slip += 5
    const spread = byRank(SKILL[skill])
    const extra = rank >= 3 ? slip : byRank(slip)
    const at = Math.max(0, framesOf((l.slot + turnBeats(layout)) * half) + jitter(rng, spread))
    let dir = l.dir
    if (rng() % 100 < spread + extra) dir = (l.dir + 1 + (rng() % 3)) % 4
    return { at: msOf(at), dir }
  })
}

export const dancePoints = (steps: JudgedStep[]): number => steps.reduce((s, p) => s + p.points, 0)
