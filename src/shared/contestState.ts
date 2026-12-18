// Concours : état d'un concours en cours et événements que l'écran jouera l'un après l'autre.
import type { Rng } from './catch'
import type { ContestData, ContestCategory } from './contestTypes'
import { CONTESTANT_COUNT, NONE, NO_STRING, NUM_APPEALS } from './contestTypes'

// Un concurrent (les 3 adversaires viennent de la ROM, le joueur de son monstre)
export interface ContestMon {
  species: number // numéro national
  nickname: string
  trainer: string
  gfx: number // apparence du dresseur (adversaires) ; -1 = le joueur
  aiFlags: number
  moves: number[] // 4 numéros d'attaque ROM (0 = vide)
  cool: number
  beauty: number
  cute: number
  smart: number
  tough: number
  sheen: number
  opponentIndex: number // indice dans ContestData.opponents (-1 = joueur)
}

// État d'un concurrent pendant les appels (même sens que les champs du jeu)
export interface Status {
  baseAppeal: number
  appeal: number
  pointTotal: number
  currMove: number
  prevMove: number
  moveCategory: number
  ranking: number
  moveRepeatCount: number
  noMoreTurns: boolean
  nervous: boolean
  numTurnsSkipped: number
  condition: number // 0, 10, 20 ou 30 (étoiles)
  jam: number
  jamReduction: number
  resistant: boolean
  immune: boolean
  moreEasilyStartled: boolean
  usedRepeatableMove: boolean
  conditionMod: number // 0 aucun, 1 gain, 2 perte
  turnOrderMod: number
  turnOrderModAction: number // 1 premier, 2 dernier, 3 mélangé
  turnSkipped: boolean
  exploded: boolean
  overrideCategoryExcitementMod: boolean
  appealTripleCondition: boolean
  jamSafetyCount: number
  effectStringId: number
  effectStringId2: number
  repeatedMove: boolean
  repeatedPrevMove: boolean
  completedComboFlag: boolean
  hasJudgesAttention: boolean
  judgesAttentionWasRemoved: boolean
  usedComboMove: boolean
  completedCombo: number
  comboAppealBonus: number
  repeatJam: number
  nextTurnOrder: number
  attentionLevel: number
}

export const newStatus = (): Status => ({
  baseAppeal: 0, appeal: 0, pointTotal: 0, currMove: 0, prevMove: 0, moveCategory: 0, ranking: 0, moveRepeatCount: 0, noMoreTurns: false,
  nervous: false, numTurnsSkipped: 0, condition: 0, jam: 0, jamReduction: 0, resistant: false, immune: false, moreEasilyStartled: false,
  usedRepeatableMove: false, conditionMod: 0, turnOrderMod: 0, turnOrderModAction: 0, turnSkipped: false, exploded: false,
  overrideCategoryExcitementMod: false, appealTripleCondition: false, jamSafetyCount: 0, effectStringId: NO_STRING, effectStringId2: NO_STRING,
  repeatedMove: false, repeatedPrevMove: false, completedComboFlag: false, hasJudgesAttention: false, judgesAttentionWasRemoved: false,
  usedComboMove: false, completedCombo: 0, comboAppealBonus: 0, repeatJam: 0, nextTurnOrder: NONE, attentionLevel: 0
})

export type HeartReason = 'appeal' | 'jam' | 'combo' | 'repeat' | 'crowd'

// Événements : l'écran les rejoue dans l'ordre. `contestant` = indice 0-3 (le joueur est le 3).
export type ContestEvent =
  | { t: 'intro'; points: number[]; order: number[] } // points du tour d'introduction, ordre de passage du 1er appel
  | { t: 'roundStart'; appeal: number; order: number[]; playerCanAppeal: boolean }
  | { t: 'turnStart'; contestant: number; turn: number }
  | { t: 'skipTurn'; contestant: number } // regarde les autres
  | { t: 'tooNervous'; contestant: number; move: number }
  | { t: 'move'; contestant: number; move: number; category: number } // appel avec l'attaque
  | { t: 'message'; contestant: number; id: number; move: number; mood: number } // phrase d'effet (mood = catégorie de l'attaque du lanceur, pour la gêne/peur)
  | { t: 'hearts'; contestant: number; from: number; delta: number; reason: HeartReason }
  | { t: 'judge'; symbol: 'first' | 'last' | 'scramble' | 'star' | 'combo' | 'comboDone' | 'repeat' }
  | { t: 'condition'; contestant: number; change: 'gain' | 'lose'; stars: number }
  | { t: 'status'; contestant: number; nervous: boolean; attention: boolean; skipsNext: boolean }
  | { t: 'combo'; contestant: number; phase: 'start' | 'done'; bonus: number }
  | { t: 'repeat'; contestant: number; jam: number }
  | { t: 'cantNext'; contestant: number } // ne pourra pas appeler au prochain tour
  | { t: 'crowd'; contestant: number; change: number; level: number; bonus: number; kind: 'up' | 'down' | 'none' | 'watching' }
  | { t: 'roundEnd'; appeal: number; points: number[]; ranking: number[]; attention: number[]; nextOrder: number[] }
  | { t: 'final'; round1: number[]; round2: number[]; total: number[]; placing: number[] } // placing[i] = place (0 = 1er) du concurrent i

export interface Excitement {
  moveExcitement: number
  frozen: boolean
  freezer: number
  appealBonus: number
}

export interface AppealResults {
  jam: number
  jam2: number
  jamQueue: number[]
  unnerved: number[]
  contestant: number
}

export interface Contest {
  data: ContestData
  category: ContestCategory
  rank: number
  mons: ContestMon[]
  player: number
  status: Status[]
  round1: number[]
  appealNumber: number
  turnNumber: number
  applause: number // jauge 0-5 (4 = presque pleine, plus de 4 = remise à 0)
  order: number[] // order[concurrent] = tour de passage (0 à 3)
  moveHistory: number[][] // [appel][concurrent]
  excitementHistory: number[][]
  excitement: Excitement
  results: AppealResults
  appealTotals: number[]
  phase: 'moves' | 'turns' | 'ended'
  events: ContestEvent[]
  rnd: Rng
  finalResult: { round2: number[]; total: number[]; placing: number[] } | null
}

export const rndInt = (c: { rnd: Rng }, n: number): number => Math.floor(c.rnd() * n) % n

export const emptyHistory = (): number[][] => Array.from({ length: NUM_APPEALS }, () => new Array(CONTESTANT_COUNT).fill(0))
export const emit = (c: Contest, e: ContestEvent): void => void c.events.push(e)
