// Instructions de déplacement des scripts de Sinnoh.
import { sinnohMapId } from '../sinnoh'
import type { SinnohOp } from './types'

export const voyagesOp: SinnohOp = async (op, a, c) => {
  if (op === 'dsseabreak') {
    await c.host.story?.('sinnohseabreak', [])
    return true
  }
  if (op !== 'dsturnback') return null
  // piliers vus et salles traversées : les deux variables que les salles augmentent
  const roll = (await c.host.story?.('sinnohturnback', [c.vars[a[0]] ?? 0, c.vars[a[1]] ?? 0])) ?? 0
  const here = c.host.playerPos?.()
  if (roll && here) {
    const hall = (await c.host.story?.('sinnohturnbackhall', [])) ?? 0
    const warpId = roll >= 4096 ? (roll >> 12) - 1 : undefined
    c.host.setWarpDests?.(here, { ...sinnohMapId(roll & 4095), warpId, back: sinnohMapId(hall) })
  }
  return true
}
