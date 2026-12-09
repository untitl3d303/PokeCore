// Bords « à sens unique » des cases (comportements ROM 0x30-0x37) : liseré au nord d'un plateau de grotte, rebords...
// La case reste marchable, mais un de ses côtés est un mur : on ne la traverse pas par ce côté.
// Codes stockés : 0 rien, puis 1 est, 2 ouest, 3 nord, 4 sud, 5 nord-est, 6 nord-ouest, 7 sud-est, 8 sud-ouest.
export const WALL_FIRST_BEHAVIOR = 0x30

export function wallCodeOf(behavior: number): number {
  return behavior >= WALL_FIRST_BEHAVIOR && behavior < WALL_FIRST_BEHAVIOR + 8 ? behavior - WALL_FIRST_BEHAVIOR + 1 : 0
}

const EAST = new Set([1, 5, 7])
const WEST = new Set([2, 6, 8])
const NORTH = new Set([3, 5, 6])
const SOUTH = new Set([4, 7, 8])

export type WallDir = 'up' | 'down' | 'left' | 'right'

// Vrai si le pas dans `dir` est bloqué : la case quittée a un mur de ce côté, ou la case visée a un mur du côté d'où l'on vient
// (règle du jeu : en allant vers le sud, bloqué si la case de départ est « sud fermé » ou la case visée « nord fermé »).
export function wallBlocks(from: number, to: number, dir: WallDir): boolean {
  switch (dir) {
    case 'down':
      return SOUTH.has(from) || NORTH.has(to)
    case 'up':
      return NORTH.has(from) || SOUTH.has(to)
    case 'left':
      return WEST.has(from) || EAST.has(to)
    case 'right':
      return EAST.has(from) || WEST.has(to)
  }
}
