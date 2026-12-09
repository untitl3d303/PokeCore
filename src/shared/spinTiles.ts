// Cases « flèche » du repère Rocket (comportements ROM FR 0x54-0x57) : elles poussent le joueur d'office dans leur sens,
// case après case, jusqu'à une case d'arrêt (0x58) ou un mur. Ordre vérifié sur la carte : droite, gauche, haut, bas.
export const SPIN_FIRST = 0x54
export const SPIN_STOP = 0x58
const DIRS = ['right', 'left', 'up', 'down'] as const

export function spinDir(behavior: number): (typeof DIRS)[number] | null {
  return behavior >= SPIN_FIRST && behavior < SPIN_STOP ? DIRS[behavior - SPIN_FIRST] : null
}

// Tapis / flèches de sortie (MB_*_ARROW_WARP de FR/LG) : on sort en appuyant dans ce sens, pas en marchant dessus.
export const ARROW_WARP: Record<number, 'left' | 'right' | 'up' | 'down'> = { 0x62: 'right', 0x63: 'left', 0x64: 'up', 0x65: 'down' }
