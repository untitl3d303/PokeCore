// Arbres à Noigrumes de Johto : l'arbre cueilli aujourd'hui montre son image vide.
import { SINNOH_LOOK } from '@shared/sinnohLooks'
import { APRICORN_TREE_SPRITE } from '@shared/johtoApricorns'
import type { HostPart } from './types'

export const johtoTreesHost: HostPart = (op, args, d) => {
  if (op !== 'apritree') return null
  if (!d.silent) d.scene()?.showObject(Number(args[0]), true, SINNOH_LOOK + APRICORN_TREE_SPRITE)
  return 0
}
