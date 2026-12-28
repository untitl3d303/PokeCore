// Hall de Combat (Platine et HeartGold) : règles sans hasard. Une seule créature, série de dix, type et rang choisis.
// Les bornes et la formule du niveau sont « supposées » (vues seulement dans la décompilation, à vérifier en jeu).

/** Types comptés comme dans les fiches d'espèce (0 = Normal ... 16 = Ténèbres, sans « ??? »). */
export const HALL_TYPES = 17
export const HALL_MATRON = 17 // case « ??? » : la Meneuse
export const HALL_RANKS = 10
export const HALL_MIN_LEVEL = 30
/** Ordre de la grille des types à l'écran (supposé). */
export const HALL_GRID = [0, 9, 10, 12, 11, 14, 1, 3, 4, 2, 13, 6, 5, 7, 15, 16, 8]
// Fiches du Hall : quatre groupes d'espèces, de la plus faible à la plus forte (premières fiches, supposé)
const GROUPS = [1, 155, 271, 376]
const BY_RANK = [[0, 0], [0, 0], [0, 1], [0, 1], [0, 1], [1, 2], [1, 2], [1, 2], [2, 3], [2, 3]]

export interface DsHallRun {
  species: number // numéro national de la créature inscrite
  ranks: number[] // combats gagnés par type (17)
  type: number | null // type choisi pour le combat à venir ; 17 = Meneuse
  used: number[] // fiches déjà affrontées dans la série de dix
  trainers: number[] // dresseurs déjà affrontés
}

export interface DsHallSave {
  species: number
  ranks: number[]
}

/** Fiches [première, dernière] d'un groupe ; `count` = nombre de fiches (la 0 est vide). */
export function hallGroup(group: number, count: number): [number, number] {
  const first = GROUPS[group]
  return [first, (GROUPS[group + 1] ?? count) - 1]
}

/** Fiches proposées selon le rang (0 à 9). */
export function hallRange(rank: number, count: number): [number, number] {
  const [a, b] = BY_RANK[Math.max(0, Math.min(HALL_RANKS - 1, rank))]
  return [hallGroup(a, count)[0], hallGroup(b, count)[1]]
}

/** Groupe où se trouve la fiche d'une espèce (Meneuse d'argent) ; le dernier si elle n'y est pas. */
export function hallGroupOf(index: number): number {
  for (let g = GROUPS.length - 1; index > 0 && g >= 0; g--) if (index >= GROUPS[g]) return g
  return GROUPS.length - 1
}

/** Niveau de l'adversaire : dépend du niveau de la créature, du rang choisi et du nombre de types déjà battus. */
export function hallLevel(level: number, ranks: readonly number[], type: number): number {
  const root = Math.sqrt(level)
  const rank = ranks[type] ?? 0
  const span = root * 5
  const bonus = level / span < 1 ? rank : (rank * level) / span
  const beaten = ranks.filter((r, t) => r > 0 || t === type).length
  const out = Math.ceil(level - root * 3 + bonus + Math.max(0, beaten - 1) * 0.5)
  return Math.max(1, Math.min(100, level, out))
}

export const hallIv = (rank: number): number => 8 + 2 * Math.max(0, Math.min(HALL_RANKS - 1, rank))
export const hallAi = (rank: number): number => (rank + 1 >= 8 ? 7 : rank + 1 >= 4 ? 1 : 0)

/** Victoire : le rang du type monte ; tous les types au sommet, ils redescendent d'un cran. */
export function hallRankUp(ranks: number[], type: number): void {
  if (type >= HALL_TYPES) return
  ranks[type] = Math.min(HALL_RANKS, (ranks[type] ?? 0) + 1)
  if (ranks.every((r) => r >= HALL_RANKS)) ranks.fill(HALL_RANKS - 1)
}

export interface HallOpen {
  counter: string[] // comptoir (100 phrases)
  scene: string[] // salle de combat (37 phrases)
  running: 'here' | 'other' | null
  player: string
  art: HallArt | null // grille des types de la ROM ; null : liste du jeu
}

export interface HallArt {
  grid: string
  gray: string // la même, cases éteintes
}

export interface HallState {
  inSeries: number // 1 à 10
  brain: 0 | 1 | null
  chosen: boolean
  name: string // la créature inscrite
  types: { type: number; name: string; rank: number }[] // dans l'ordre de la grille, rang 0 à 10
}

export interface HallFight {
  id: number
  brain: 0 | 1 | null
  intro: string
  win: string
  lose: string
}

export type DsHallAsk =
  | { op: 'hallopen' }
  | { op: 'halleligible' } // places de l'équipe qui ne peuvent pas entrer
  | { op: 'hallstreak'; slot: number } // série en cours avec une autre espèce ?
  | { op: 'hallenter'; slot: number }
  | { op: 'hallstate' }
  | { op: 'hallpick'; type: number }
  | { op: 'hallfight' }
