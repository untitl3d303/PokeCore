// Objets animés du décor de Johto : déroulement.
import type { SinnohOp } from './types'

export const johtoPropsOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('jp')) return null
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  if (op === 'jptrap') await c.host.ds?.('jpTrap', value(a[0]))
  else if (op === 'jpalarm') await c.host.ds?.('jpAlarm')
  else if (op === 'jpwing') await c.host.ds?.('jpWing', a[0], a[1])
  else return null
  return true
}
