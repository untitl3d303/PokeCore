// Compteur de la Tour Perdue : instructions « ds » jouées par runScript.
import type { SinnohOp } from './types'

export const underOp: SinnohOp = async (op, a, c) => {
  if (op === 'dsunderspirit') {
    c.vars[a[0]] = (await c.host.story?.('underspirit', [])) ?? 0
    return true
  }
  if (op === 'dsunderclear') {
    await c.host.story?.('underclear', [])
    return true
  }
  return null
}
