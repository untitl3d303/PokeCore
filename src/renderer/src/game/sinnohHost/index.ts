// Côté fenêtre des scripts de Sinnoh : une seule porte d'entrée (VmHost.ds), un fichier par sujet.
import { fieldHost } from './field'
import { itemsHost } from './items'
import { scenesHost } from './scenes'
import { storyHost } from './story'
import type { HostDeps } from './types'

export const sinnohHost = (d: HostDeps) => async (op: string, ...args: unknown[]): Promise<number> => {
  for (const f of [itemsHost, scenesHost, storyHost, fieldHost]) {
    const r = f(op, args, d)
    if (r !== null) return r
  }
  console.warn('Sinnoh, demande inconnue :', op)
  return 0
}
