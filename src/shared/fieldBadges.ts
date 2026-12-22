// Badge exigé par SURF et VOL sur la carte : le numéro du badge et la base des drapeaux changent selon le jeu
// (Rouge Feu : SURF = 5e, VOL = 3e ; Émeraude : SURF = 5e, VOL = 6e, sFieldMoves de la ROM).
import { sysIds } from './gameProfile'

type Sys = ReturnType<typeof sysIds>

export function fieldBadgeFlag(move: 'surf' | 'fly', sys: Sys): number {
  const emerald = sys === sysIds('emerald')
  return sys.badgeBase + (move === 'surf' ? 4 : emerald ? 5 : 2)
}
