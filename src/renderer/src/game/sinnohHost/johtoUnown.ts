// Message du mur des Ruines d'Alpha demandé par un script : on attend que le joueur ferme la fenêtre.
import { showUnownHint } from '../johtoUnownHint'
import type { HostPart } from './types'

export const johtoUnownHost: HostPart = (op, args, d) => {
  if (op !== 'jounownhint') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  return showUnownHint(scene, Number(args[0])).catch((e) => (console.error('[johto] message', e), 0))
}
