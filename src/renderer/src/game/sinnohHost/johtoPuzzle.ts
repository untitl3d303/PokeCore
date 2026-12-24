// Puzzle de dalles des Ruines d'Alpha demandé par un script : 1 résolu, 0 quitté, -1 impossible à montrer.
import { playJohtoPuzzle } from '../johtoPuzzle'
import type { HostPart } from './types'

export const johtoPuzzleHost: HostPart = (op, args, d) => {
  if (op !== 'jopuzzle') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  return playJohtoPuzzle(scene, Number(args[0])).catch((e) => (console.error('[johto] puzzle', e), -1))
}
