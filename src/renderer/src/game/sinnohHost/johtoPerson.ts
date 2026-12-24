// Questions des scripts de Johto à la scène : la sortie de l'ascenseur, la case d'un personnage
// (Johto : le script du Bois aux Chênes suit l'oiseau à la trace). x + y * 1024 ; -1 = absent.
import { sinnohZone } from '@shared/sinnoh'
import type { HostPart } from './types'

export const johtoPersonHost: HostPart = (op, args, d) => {
  if (op === 'liftStop') { // carte où mène la porte de l'ascenseur
    const to = d.lift?.()
    return to ? sinnohZone(to.group, to.map) : -1
  }
  if (op !== 'johtoPerson') return null
  const at = d.scene()?.objectCell(Number(args[0]))
  return at ? at.x + at.y * 1024 : -1
}
