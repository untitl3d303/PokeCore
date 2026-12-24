// Panneaux de Sinnoh : le message qui suit s'affiche dans le cadre de la ROM.
import { setSignBoard } from '../signStore'
import type { HostPart } from './types'

export const signHost: HostPart = (op, args, d) => {
  if (op !== 'sign') return null
  const at = d.here()
  if (d.silent || !at) return 0
  const [type, icon, local] = args.map(Number)
  return window.api
    .sinnohSignBoard(at.group, at.index, type, icon, local)
    .then((b) => (setSignBoard(b), 0))
    .catch(() => 0)
}
