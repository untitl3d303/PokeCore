// Les Balls posées sur la machine du labo d'Orme, dans la salle.
import { sinnohFlag } from './sinnohFlags'

export interface JohtoLabBalls {
  count: number // Balls encore posées (les premières de la liste)
  balls: { pngBase64: string; x: number; y: number }[] // coin de chaque image dans l'image de la carte
}

const FRIEND_TOOK = sinnohFlag(0x73) // champion de Mauville battu : l'ami a pris la dernière
const RIVAL_SEEN = sinnohFlag(0x99) // le garçon croisé à Ville Griotte est parti avec la sienne

/** Comme le jeu : trois, puis deux après le choix, une après le rival, aucune après l'ami. */
export function labBallCount(flags: readonly number[], party: number): number {
  if (flags.includes(FRIEND_TOOK)) return 0
  if (flags.includes(RIVAL_SEEN)) return 1
  return party > 0 ? 2 : 3
}
