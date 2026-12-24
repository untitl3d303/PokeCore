// Concours officiel de Platine dans le jeu : ce que les scripts du hall demandent et l'écran des résultats.
import { sinnohFlag, sinnohVar } from './sinnohFlags'

// Drapeaux « maître des concours » (un par catégorie, dans l'ordre des catégories), que les scripts d'Unionpolis
// lisent pour donner leurs cadeaux ; variable « concours en cours » ; personnages de la scène à recacher.
export const CONTEST_MASTER_FLAGS: readonly number[] = [0, 1, 2, 3, 4].map((t) => sinnohFlag(2408 + t))
export const CONTEST_ONGOING_VAR = sinnohVar(0x40cc)
export const CONTEST_STAGE_HIDDEN: readonly number[] = [513, 514, 515, 516, 517].map(sinnohFlag)

export interface ContestReply {
  values?: number[] // réponses à ranger dans les variables du script
  text?: string // nom à écrire dans la phrase suivante
}

export interface PickRow { slot: number; label: string; ok: boolean; refusal: string }

export interface ResultsOpen {
  art: { stage: string; board: string; spot: string; audience: string; music: number; fanfare: number; rise: number }
  mons: { name: string; trainer: string; front: string }[] // le joueur en premier
  bars: number[][] // [épreuve][concurrent], 192 = barre pleine
  totals: number[]
  winner: number // rang du concurrent gagnant
  labels: { contest: string; rank: string; winner: string }
}

/** Numéro d'inscription d'un concurrent (0 = le joueur) et inversement : la même formule. */
export const entryOf = (who: number): number => 3 - who

/** Demandes des scripts ; l'instruction porte leur rang (les instructions ne portent que des nombres). */
export const HALL_ASKS = ['mode', 'new', 'end', 'placement', 'winner', 'entry', 'gfx', 'fame', 'hasribbon', 'accessory', 'info', 'skip', 'run', 'flash', 'judge', 'trainer', 'mon', 'rank', 'type', 'winnertrainer', 'winnermon', 'ribbonname'] as const
export type HallAsk = (typeof HALL_ASKS)[number]
