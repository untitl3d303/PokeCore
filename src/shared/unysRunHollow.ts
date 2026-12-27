// Trouées Cachées : ce que la partie garde, les demandes des scripts, et la sortie (elle dépend de la Trouée où l'on est).
import type { SinnohOp } from './sinnohRun/types'
import { unysStageOp } from './unysRunStage'
import { ASK, UNYS_ASK } from './unysAsk'

/** Une Trouée pleine : emplacement (0 à 10), groupe (0 à 3), tirage du sexe (0 à 99, ou 100 : toujours mâle). */
export interface UnysHollow {
  slot: number
  group: number
  gender: number
}

export interface UnysHollows {
  steps: number // pas faits à Unys : tous les 256, les Trouées vides peuvent se remplir
  current: number // Trouée où l'on est entré
  full: Record<number, UnysHollow> // par numéro ; absente : vide
}

/** Demandes d'un script (deuxième valeur après ASK.hollow). */
export const HOLLOW = { set: 0, enter: 1, get: 2, reset: 3, current: 4 } as const

const LANDING = 7 // zone, origine x et y, groupe, carte, x, y
const NEW_FRAME = 255

export const unysHollowOp: SinnohOp = async (op, a, c) => {
  if (op !== 'u_hollowout') return null
  const n = (await c.host.story?.(UNYS_ASK, [ASK.hollow, HOLLOW.current])) ?? 0
  const [zone, ox, oy, group, map, x, y] = a.slice(n * LANDING, (n + 1) * LANDING)
  if (!zone) return 'end'
  await unysStageOp('u_leave', [zone, ox, oy], c)
  await c.host.ds?.('prewarp')
  await c.warp?.({ kind: 'warpstay', group, map, warpId: NEW_FRAME, x, y })
  await c.host.ds?.('arrive', 'down')
  await unysStageOp('u_arrived', [], c)
  return true
}
