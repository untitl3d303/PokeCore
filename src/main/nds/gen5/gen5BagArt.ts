// Dessins du Sac (a/0/8/7) : fonds des deux écrans, le sac ouvert sur la poche, les lignes, le curseur et la barre de
// défilement, avec les numéros de fichiers que le programme du jeu charge (sac du garçon).
import type { NdsRom } from '../ndsRom'
import type { Img } from '../gen4/gen4UiGfx'
import type { UnysArt } from '../../../shared/unysMenus'
import { cell, firstCell } from './gen5Cells'
import { files, layers } from './gen5Screens'

/** Image du sac choisi sur chaque poche : objets, soins, CT, baies, objets rares. */
const TABS = [9, 8, 6, 7, 5]

export function gen5BagArt(rom: NdsRom, _common: Buffer[]): Pick<UnysArt<Img>, 'bag'> {
  const b = files(rom, 'a/0/8/7', 40)
  const row = (bank: number) => cell(b[19], b[20], b[21], firstCell(b[18], 0), bank)
  return {
    bag: {
      list: layers(b, 4, [[5, 3]]),
      item: layers(b, 8, [[7, 6], [23, 17]], 1),
      tabs: TABS.map((seq) => cell(b[14], b[15], b[16], firstCell(b[13], seq))),
      row: row(0),
      rowOn: row(1),
      cursor: cell(b[26], b[27], b[28], firstCell(b[25], 1)),
      scroll: cell(b[26], b[27], b[28], firstCell(b[25], 0))
    }
  }
}
