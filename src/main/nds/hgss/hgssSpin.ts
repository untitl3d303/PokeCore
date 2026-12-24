// Arène de Jadielle : les cases flèche de HeartGold (0x40 à 0x43 : est, ouest, nord, sud) et la case d'arrêt (0x4d)
// deviennent celles que la scène de carte sait faire glisser (shared/spinTiles).
import { SPIN_FIRST, SPIN_STOP } from '../../../shared/spinTiles'
import type { Tile } from '../gen4/gen4Tiles'
import type { Cell } from '../gen4/sinnohTiles'

const ARROW = 0x40
const STOP = 0x4d

export function spinCells(cells: Cell[], tiles: (Tile | null)[]): void {
  tiles.forEach((t, i) => {
    if (!t || t.blocked) return
    if (t.kind >= ARROW && t.kind < ARROW + 4) cells[i].attr = SPIN_FIRST + t.kind - ARROW
    else if (t.kind === STOP) cells[i].attr = SPIN_STOP
  })
}
