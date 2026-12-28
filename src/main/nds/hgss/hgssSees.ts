// Un terrain échangé se voit aussi depuis les cartes voisines : chaque image de zone dessine le tour de ses blocs.
import type { NdsRom } from '../ndsRom'
import { readMatrix } from '../gen4/gen4Maps'
import { zoneBlocks } from '../gen4/gen4Zone'
import { readHgssZones } from './hgssMaps'

/** Vrai si l'un des `blocks` (colonne, ligne) de la carte de la région `matrix` est dans la zone ou dans son tour. */
export function zoneSees(rom: NdsRom, zone: number, matrix: number, blocks: readonly (readonly number[])[]): boolean {
  const header = readHgssZones(rom)[zone]
  if (!header || header.matrix !== matrix || matrix !== 0) return false
  const own = zoneBlocks(readMatrix(rom, matrix), zone)
  if (!own.length) return false
  const xs = own.map((b) => b.x), zs = own.map((b) => b.z)
  return blocks.some(([x, z]) => x >= Math.min(...xs) - 1 && x <= Math.max(...xs) + 1 && z >= Math.min(...zs) - 1 && z <= Math.max(...zs) + 1)
}
