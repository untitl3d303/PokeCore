// Niveaux de difficulté de la partie : choisis par l'hôte dans le lanceur, modifiables en cours de partie.
// Normal = la ROM telle quelle. Difficile / Hardcore : bonus de niveau selon les badges ; pour les DRESSEURS seulement,
// IV parfaits, IA qui calcule les dégâts (src/main/battleAiSmart.ts) et, en Hardcore, attaques de couverture.
import { trObj } from './trLazy'
export type Difficulty = 'normal' | 'hard' | 'hardcore'

export type TrainerAi = 'rom' | 'smart' | 'perfect' // scripts d'IA de la ROM / meilleure attaque / meilleure attaque + menace et vitesse

export interface DifficultyInfo {
  id: Difficulty
  name: string
  description: string
  levelBonus: readonly number[] // niveaux en plus des adversaires (dresseurs et sauvages), indice = badges du joueur (0 à 8)
  leagueBonus: number // niveaux en plus contre le Conseil 4 et le Maître
  perfectIvs: number // statistiques à 31 IV par monstre de dresseur (0 = IV au hasard)
  trainerAi: TrainerAi
  coverageMoves: boolean // attaques des dresseurs choisies pour contrer leurs faiblesses (src/shared/movesetPick.ts)
  // Changements de monstre et objets des dresseurs (src/shared/trainerAi.ts).
  switchChance: number // probabilité de changer de monstre quand une raison existe (0 à 1)
  switchGap: number // tours minimum entre deux changements
  healBelow: number // fraction de PV sous laquelle le dresseur se soigne avec ses objets
  optimalAi: boolean // changements et soins choisis au mieux
}

const DIFF_BASE: Omit<DifficultyInfo, 'name' | 'description'>[] = [
  { id: 'normal', levelBonus: [0, 0, 0, 0, 0, 0, 0, 0, 0], leagueBonus: 0, perfectIvs: 0, trainerAi: 'rom', coverageMoves: false, switchChance: 0.3, switchGap: 3, healBelow: 0.25, optimalAi: false },
  { id: 'hard', levelBonus: [0, 0, 1, 1, 2, 2, 3, 3, 4], leagueBonus: 5, perfectIvs: 3, trainerAi: 'smart', coverageMoves: false, switchChance: 1, switchGap: 3, healBelow: 0.33, optimalAi: false },
  { id: 'hardcore', levelBonus: [0, 1, 2, 3, 4, 5, 6, 7, 8], leagueBonus: 10, perfectIvs: 6, trainerAi: 'perfect', coverageMoves: true, switchChance: 1, switchGap: 2, healBelow: 0.4, optimalAi: true }
]

const DIFF_TEXT: Record<Difficulty, { name: [string, string]; description: [string, string] }> = {
  normal: { name: ['Normal', 'Normal'], description: ["Niveaux d'origine, l'IA d'origine du jeu pour chaque dresseur.", "Original levels, the game's original AI for every Trainer."] },
  hard: {
    name: ['Difficile', 'Hard'],
    description: ['+1 niveau tous les 2 badges (+5 à la Ligue). Les dresseurs jouent leur meilleure attaque, changent de monstre quand il le faut, 3 IV au maximum.', '+1 level every 2 badges (+5 at the League). Trainers play their best move, switch when needed, 3 maxed IVs.']
  },
  hardcore: {
    name: ['Hardcore', 'Hardcore'],
    description: ['+1 niveau par badge (+10 à la Ligue). Dresseurs sans erreur, 6 IV au maximum, attaques choisies pour contrer leurs faiblesses.', '+1 level per badge (+10 at the League). Flawless Trainers, 6 maxed IVs, moves picked to cover their weaknesses.']
  }
}

export const DIFFICULTIES: DifficultyInfo[] = DIFF_BASE.map((d) => trObj(d, DIFF_TEXT[d.id]))

export const DEFAULT_DIFFICULTY: Difficulty = 'normal'

// Ancien mode « impossible » (retiré au step 493) : devient Hardcore.
export function cleanDifficulty(id: unknown): Difficulty | null {
  if (id === 'impossible') return 'hardcore'
  return DIFFICULTIES.some((d) => d.id === id) ? (id as Difficulty) : null
}

export function difficultyInfo(id: unknown): DifficultyInfo {
  const c = cleanDifficulty(id)
  return DIFFICULTIES.find((d) => d.id === c) ?? DIFFICULTIES[0]
}

// Niveau d'un monstre adverse selon la difficulté et les badges du joueur (entre 1 et 100).
export function scaleLevel(level: number, d: DifficultyInfo, badges = 0, league = false): number {
  const i = Math.max(0, Math.min(d.levelBonus.length - 1, Math.floor(badges)))
  const bonus = league ? Math.max(d.leagueBonus, d.levelBonus[i]) : d.levelBonus[i]
  return Math.min(100, Math.max(1, Math.round(level) + bonus))
}

// IV d'un monstre de dresseur : `count` statistiques tirées au hasard passées à 31.
export function perfectIvStats<T extends string>(ids: readonly T[], count: number, rng: () => number = Math.random): T[] {
  const pool = [...ids]
  const out: T[] = []
  while (out.length < Math.min(count, ids.length)) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  return out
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

// IA de secours (sans données d IA de la ROM) : meilleure attaque avec la probabilité aiSkill, sinon une attaque utilisable au hasard.
export function pickFoeMove(moves: AiMove[], ownTypes: string[], effect: (type: string) => number, aiSkill: number, rng: () => number): number {
  const usable = moves.map((m, i) => (m.usable ? i : -1)).filter((i) => i >= 0)
  if (usable.length === 0) return 0
  if (rng() < aiSkill) {
    const b = bestMoveIndex(moves, ownTypes, effect)
    if (b >= 0) return b
  }
  return usable[Math.floor(rng() * usable.length)]
}
