// Créature qui suit : instruction « jopet » (écrite par nds/hgss/ops/follower).
import { PARTNER_OBJ, PET_HERE, PET_OP } from '../johtoFollower'
import { decodeMovements, type MoveAct } from '../movement'
import type { SinnohOp } from './types'

const DIRS = ['up', 'down', 'left', 'right'] as const

const ACTS: Record<number, (value: number) => MoveAct[]> = {
  [PET_OP.face]: () => [{ k: 'facePlayer' }],
  [PET_OP.hold]: (v) => [{ k: 'lock', on: v === 1 }],
  [PET_OP.act]: (v) => decodeMovements([v]),
  [PET_OP.out]: () => [{ k: 'visible', on: true }],
  [PET_OP.hop]: () => [{ k: 'jumpInPlace', d: 'down' }],
  [PET_OP.happy]: () => [{ k: 'emote', e: 'smile' }],
  [PET_OP.put]: (v) => [v === PET_HERE ? { k: 'place', side: null, d: 'down' } : { k: 'place', side: DIRS[v >> 2], d: DIRS[v & 3] }]
}

export const johtoFollowerOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jopet') return null
  if (a[0] === PET_OP.ask) {
    const out = (await c.host.petOut?.()) ?? false
    c.vars[a[1]] = Number(a[2] ? !out : out)
    return true
  }
  const acts = ACTS[a[0]]?.(a[1])
  if (acts?.length) c.host.moveObject?.(PARTNER_OBJ, acts)
  return true
}
