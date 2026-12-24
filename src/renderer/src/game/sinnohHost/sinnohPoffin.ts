// Fenêtre des Poffins demandée par un script : la cuisson.
import { cookPoffins } from '../sinnohPoffinCook'
import type { HostPart } from './types'

export const sinnohPoffinHost: HostPart = (op, args, d) => {
  if (op !== 'poffincook') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  return cookPoffins(scene, Number(args[0]) || 0, { bagPick: d.bagPick, here: d.here() }).then((done) => (done ? 1 : 0))
}
