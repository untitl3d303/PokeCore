// Porte d'un script DS : rien pendant un script de chargement, et jamais plus de quelques secondes d'attente.
import type { HostPart } from './types'

export const dsDoorHost: HostPart = (op, args, d) => {
  if (op !== 'dsdoor') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  const [open, x, y] = args.map(Number)
  const limit = new Promise<void>((done) => setTimeout(done, 2000))
  return Promise.race([scene.scriptDoor(open === 1, x, y), limit]).then(() => 0)
}
