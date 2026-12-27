// Ascenseurs de l'arène de Port Yoneuve : ils ne changent ni case ni drapeau ; seule la vue en 3D les montre
// (gen5FieldLift). 391 : plateau posé en bas, 396 : plateau de l'arène, 398 : monte-charge de l'entrée.
import type { Family } from './unysOpKit'

const KINDS: Record<number, number> = { 391: 0, 396: 1, 398: 2 } // rang dans UNYS_LIFTS (shared/unysRunStage)

export const unysLiftOps: Family = (c, x) => {
  if (c.id === 616) return x.push(['u_web', c.args[0] ?? 0]), 'next' // cocon posé de la 3e arène qui se défait
  const kind = KINDS[c.id]
  if (kind === undefined) return null
  x.push(['u_lift', kind, c.args[0] ?? 0, c.args[1] ?? 0])
  return 'next'
}
