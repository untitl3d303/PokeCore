// Ce que la fenêtre fait pour les scripts de légendaires.
import { tr } from '@shared/lang/tr'
import type { HostPart } from './types'

export const legendsHost: HostPart = (op, args, d) => {
  if (op !== 'tabletName') return null // nom gravé sur la tablette : 0 = gravé, 1 = annulé
  if (d.silent || !d.askName) return 0
  const buffers = args[0] as string[]
  return d.askName(tr('Quel nom graver ?', 'What name should be engraved?'), '').then((name) => {
    if (name === null) return 1
    buffers[args[1] as number] = name
    return 0
  })
}
