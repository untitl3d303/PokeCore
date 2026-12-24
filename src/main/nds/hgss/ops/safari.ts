// Parc Safari de Johto : entrée, sortie, défis de Baoba, Customiseur de Zone.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const NAMES_BANK = 428 // noms des douze zones
const MENU_BANK = 429 // menu du Customiseur

export const translateSafari: Translate = ({ c, a, v, push, text }) => {
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  switch (c.cmd) {
    case HGSS_OWN + 0x1bf: return op('josafari', a[0], a[1]) // 0 : entrée (30 Safari Balls), 1 : sortie
    case HGSS_OWN + 0x317: return op('josafarichallenge', a[0], v(1))
    case HGSS_OWN + 0x318: return op('josafariigt')
    case HGSS_OWN + 0x2cc: // le Customiseur (textes : « échanger avec ? », « la mettre où ? », échanger, ordre, retour, zones)
      return op('josafaricustom', text(MENU_BANK, 1), text(MENU_BANK, 2), text(MENU_BANK, 7), text(MENU_BANK, 8), text(MENU_BANK, 4), text(NAMES_BANK, 0), text(MENU_BANK, 3))
  }
  return null
}
