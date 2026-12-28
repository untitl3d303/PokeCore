// Parc de l'Amitié : commandes des scripts.
import type { SinnohOp } from './types'

export const parkOps: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('sinnohpark')) return null
  const story = async (name: string, ...args: number[]): Promise<number> => (await c.host.story?.(name, args)) ?? 0
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  if (op === 'sinnohparkset') {
    const what = value(a[0])
    if (what === 0 || what === 1) await story(what === 0 ? 'sinnohparkstart' : 'sinnohparkend')
  } else if (op === 'sinnohparkhas') {
    if (a[1] && !c.vars[a[1]]) c.vars[a[1]] = 2000 // record de départ, celui du rival (supposé)
    await c.host.ds?.('parkchoose')
    c.vars[a[0]] = (await story('sinnohparkcount')) === 6 ? 1 : 0
  } else if (op === 'sinnohparkmove') await story('sinnohparkmove')
  else if (op === 'sinnohparkpoints') c.vars[a[1]] = await story('sinnohparkpoints', value(a[0]))
  else return null
  return true
}
