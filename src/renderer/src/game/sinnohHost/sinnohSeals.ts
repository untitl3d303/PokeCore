// Fenêtres des sceaux demandées par un script : éditeur du PC et étal du marché.
import { playSealEditor } from '../sinnohSeals'
import { playSealStall } from '../sinnohSealStall'
import type { HostPart } from './types'

export const sinnohSealsHost: HostPart = (op, args, d) => {
  if (op !== 'sealedit' && op !== 'sealmart') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  const work = op === 'sealedit' ? playSealEditor(scene) : playSealStall(scene, Number(args[0]) || 0)
  return work.then(() => 1).catch((e) => (console.error('[sceaux]', e), 0))
}
