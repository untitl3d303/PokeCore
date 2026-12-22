import { fieldOp } from './field'
import { itemsOp } from './items'
import { scenesOp } from './scenes'
import { storyOp } from './story'
import type { SinnohOp } from './types'

/** Essaie chaque sujet ; null = aucun ne connaît l'instruction. */
export const extraOp: SinnohOp = async (op, a, c) => {
  for (const f of [itemsOp, scenesOp, storyOp, fieldOp]) {
    const r = await f(op, a, c)
    if (r !== null) return r
  }
  return null
}
