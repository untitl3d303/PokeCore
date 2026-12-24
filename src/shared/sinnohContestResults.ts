// Résultat d'un concours de Sinnoh : les trois épreuves pèsent autant ; ruban et récompense au premier.
import type { ContestRank, ContestType, Rng } from './sinnohContest'

export const BAR_WIDTH = 192 // longueur d'une barre complète à l'écran des résultats

/** Notes d'une épreuve ramenées au même poids (poids 3333 pour un concours officiel, 10000 pour une épreuve seule). */
export function phaseScores(raw: number[], weight = 3333): number[] {
  const max = Math.max(...raw)
  if (max <= 0) return raw.map(() => 0)
  const unit = Math.floor(weight / max)
  return raw.map((v) => Math.floor((v * unit + 50) / 100))
}

/** Longueur des barres d'une épreuve : c'est leur somme qui classe. */
export function phaseBars(raw: number[], weight = 3333): number[] {
  const s = phaseScores(raw, weight)
  const max = Math.max(...s)
  const width = Math.floor((BAR_WIDTH * weight + 5000) / 10000)
  return s.map((v) => (max ? Math.floor((width * Math.floor((100 * v) / max)) / 100) : 0))
}

export interface ContestResult {
  bars: number[][] // [épreuve][concurrent]
  totals: number[]
  ranking: number[] // du premier au dernier
  place: number[] // place de chaque concurrent (0 = gagnant)
}

/** Égalité départagée au hasard. */
export function finalResult(visual: number[], dance: number[], acting: number[], rng: Rng): ContestResult {
  const bars = [visual, dance, acting].map((r) => phaseBars(r))
  const totals = [0, 1, 2, 3].map((i) => bars[0][i] + bars[1][i] + bars[2][i])
  const tie = totals.map(() => rng())
  const ranking = [0, 1, 2, 3].sort((a, b) => totals[b] - totals[a] || tie[b] - tie[a])
  return { bars, totals, ranking, place: [0, 1, 2, 3].map((i) => ranking.indexOf(i)) }
}

/** Ordre du premier tour des capacités, d'après les deux premières épreuves. */
export function firstActingOrder(visual: number[], dance: number[]): number[] {
  const v = phaseScores(visual)
  const d = phaseScores(dance)
  return [0, 1, 2, 3].sort((a, b) => v[b] + d[b] - (v[a] + d[a]) || a - b)
}

// Accessoire offert à la première victoire : barrette, ballons, coiffe puis estrade, selon la catégorie.
const PRIZES = [[73, 74, 72, 76, 75], [78, 79, 77, 81, 80], [83, 84, 82, 86, 85], [88, 89, 87, 91, 90]]
export const victoryAccessory = (type: ContestType, rank: ContestRank): number => PRIZES[rank][type]

/** Nouveaux rubans après une victoire (rangés à part de ceux des autres jeux) ; `fresh` = ruban pas encore possédé. */
export function withRibbon(ribbons: number[] | undefined, type: ContestType, rank: ContestRank): { ribbons: number[]; fresh: boolean } {
  const next = [0, 1, 2, 3, 4].map((i) => ribbons?.[i] ?? 0)
  const fresh = next[type] < rank + 1
  if (fresh) next[type] = rank + 1
  return { ribbons: next, fresh }
}
