// Extras de HeartGold : déroulement.
import type { SinnohOp } from './types'

export const johtoKeepsOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jkgen' && op !== 'jkfly') return null
  const num = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  if (op === 'jkfly') await c.host.ds?.('jkFly', num(a[0]), num(a[1]))
  else await c.host.ds?.('jkGen')
  return true
}
