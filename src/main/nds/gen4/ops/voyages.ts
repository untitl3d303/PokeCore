// Commandes de déplacement de Platine (HeartGold a ses propres numéros : rien ici pour lui).
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from './types'

export const translateVoyages: Translate = ({ c, a, v, push, stdMsg }) => {
  if (stdMsg) return null
  if (c.cmd === 0x285) return push(['dsturnback', v(0), v(1)] as IrInstr) // portes d'une salle de la Grotte Retour
  // lieu caché 3 (chemin du Paradis Fleuri) révélé
  if (c.cmd === 0x270 && a[0] === 3 && a[1] === 1) return push(['dsseabreak'])
  return null
}
