// Effets de Johto demandés par les scripts (« jofx ») : rien à montrer pendant un script de chargement.
import { playJohtoFx } from '../johtoFx'
import type { HostPart } from './types'

export const johtoFxHost: HostPart = (op, args, d) => {
  if (op !== 'jofx') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  return playJohtoFx(scene, args.map(Number)).then(() => 0, (e) => (console.error('[johto] effet', e), 0))
}
