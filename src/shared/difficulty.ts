// Niveaux de difficulté de la partie : choisis par l'hôte dans le lanceur, modifiables en cours de partie.
import { trObj } from './trLazy'
export type Difficulty = 'normal' | 'hard' | 'hardcore' | 'impossible'

export interface DifficultyInfo {
  id: Difficulty
  name: string
  description: string
  levelMult: number // multiplicateur des niveaux des monstres adverses (dresseurs et sauvages)
  aiSkill: number // 0 à 1 : IA de secours (sans données de la ROM) : chance de choisir la meilleure attaque
  trainerFlags: number // drapeaux d'IA de la ROM AJOUTÉS à ceux de chaque dresseur (voir AI_FLAGS)
  wildFlags: number // drapeaux d'IA des monstres sauvages (0 = ils jouent au hasard, comme dans le jeu)
  // Changements de monstre et objets des dresseurs (src/shared/trainerAi.ts) ; absents = valeurs de « Normal ».
  switchChance?: number // probabilité de changer de monstre quand tous ses coups sont mauvais (0 à 1)
  healBelow?: number // fraction de PV sous laquelle le dresseur se soigne avec ses objets
  optimalAi?: boolean // changements et soins choisis au mieux
}

// Bits des drapeaux d'IA du jeu (un script de la ROM par bit).
export const AI_FLAGS = { checkBadMove: 1, checkViability: 2, tryToFaint: 4, setupFirstTurn: 8, risky: 16, preferStrongest: 32, preferBatonPass: 64, hpAware: 256 }
const BASIC = AI_FLAGS.checkBadMove | AI_FLAGS.tryToFaint
const SMART = BASIC | AI_FLAGS.checkViability | AI_FLAGS.setupFirstTurn | AI_FLAGS.preferStrongest
const ALL = SMART | AI_FLAGS.risky | AI_FLAGS.hpAware

const DIFF_BASE: Omit<DifficultyInfo, 'name' | 'description'>[] = [
  { id: 'normal', levelMult: 1, aiSkill: 0, trainerFlags: 0, wildFlags: 0, switchChance: 0.3, healBelow: 0.25 },
  { id: 'hard', levelMult: 1.15, aiSkill: 0.6, trainerFlags: BASIC, wildFlags: 0, switchChance: 0.45, healBelow: 0.33 },
  { id: 'hardcore', levelMult: 1.3, aiSkill: 0.9, trainerFlags: SMART, wildFlags: AI_FLAGS.checkBadMove, switchChance: 0.65, healBelow: 0.4 },
  { id: 'impossible', levelMult: 1.5, aiSkill: 1, trainerFlags: ALL, wildFlags: BASIC | AI_FLAGS.checkViability, switchChance: 1, healBelow: 0.5, optimalAi: true }
]

const DIFF_TEXT: Record<Difficulty, { name: [string, string]; description: [string, string] }> = {
  normal: { name: ['Normal', 'Normal'], description: ["Niveaux d'origine, l'IA d'origine du jeu pour chaque dresseur.", "Original levels, the game's original AI for every Trainer."] },
  hard: { name: ['Difficile', 'Hard'], description: ['Niveaux +15 %, tous les dresseurs évitent les mauvaises attaques et cherchent le K.O.', 'Levels +15%, all Trainers avoid bad moves and go for the KO.'] },
  hardcore: { name: ['Hardcore', 'Hardcore'], description: ['Niveaux +30 %, tous les dresseurs jouent comme des champions d’arène ; les sauvages évitent les mauvaises attaques.', 'Levels +30%, all Trainers play like Gym Leaders; wild {#Mon} avoid bad moves.'] },
  impossible: { name: ['Impossible', 'Impossible'], description: ['Niveaux +50 %, IA complète pour tous les dresseurs ; les sauvages réfléchissent aussi.', 'Levels +50%, full AI for all Trainers; wild {#Mon} think too.'] }
}

export const DIFFICULTIES: DifficultyInfo[] = DIFF_BASE.map((d) => trObj(d, DIFF_TEXT[d.id]))

export const DEFAULT_DIFFICULTY: Difficulty = 'normal'

export function difficultyInfo(id: unknown): DifficultyInfo {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0]
}

// Niveau d'un monstre adverse selon la difficulté (entre 1 et 100).
export function scaleLevel(level: number, d: DifficultyInfo): number {
  return Math.min(100, Math.max(1, Math.round(level * d.levelMult)))
}

export interface AiMove {
  bp: number // puissance (0 = attaque de statut)
  type: string
  accuracy: number // 0 à 100 (100 si l'attaque ne rate jamais)
  usable: boolean
}

// Meilleure attaque : puissance x précision x bonus de type (STAB) x efficacité ; une attaque de statut vaut très peu.
// `effect` donne l'efficacité d'un type d'attaque contre le monstre adverse.
export function bestMoveIndex(moves: AiMove[], ownTypes: string[], effect: (type: string) => number): number {
  let best = -1
  let bestScore = -1
  moves.forEach((m, i) => {
    if (!m.usable) return
    const score = m.bp <= 0 ? 1 : m.bp * (m.accuracy / 100) * (ownTypes.includes(m.type) ? 1.5 : 1) * effect(m.type)
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  })
  return best
}

// Choix de l'adversaire : sa meilleure attaque avec la probabilité aiSkill, sinon une attaque utilisable au hasard.
export function pickFoeMove(moves: AiMove[], ownTypes: string[], effect: (type: string) => number, aiSkill: number, rng: () => number): number {
  const usable = moves.map((m, i) => (m.usable ? i : -1)).filter((i) => i >= 0)
  if (usable.length === 0) return 0
  if (rng() < aiSkill) {
    const b = bestMoveIndex(moves, ownTypes, effect)
    if (b >= 0) return b
  }
  return usable[Math.floor(rng() * usable.length)]
}
