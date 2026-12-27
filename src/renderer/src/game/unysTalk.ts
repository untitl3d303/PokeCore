// Unys, après un dialogue : le personnage reprend le sens que sa fiche lui donne ; ce qui manque encore est compté.
import type { ObjectEvent } from '@shared/maps'
import { behaviorOf } from '@shared/npcMove'
import type { Dir } from '@shared/movement'
import { getPlayRegion } from './neighbors'

export const inUnys = (): boolean => (getPlayRegion() as string) === 'unys'

/** Seulement ceux qui ne bougent pas d'eux-mêmes : les autres repartent dans leur promenade. */
export function unysTurnBack(scene: { turnObject: (id: number, dir: Dir) => void } | null, o: ObjectEvent): void {
  if (!inUnys()) return
  const b = behaviorOf(o.movement)
  if (b.mode === 'still') scene?.turnObject(o.localId, b.facing)
}

const missing = new Map<string, number>()

/** Commande de script pas encore traduite, rencontrée en jeu : une ligne dans la console de la fenêtre. */
export function unysMissing(command: string): void {
  missing.set(command, (missing.get(command) ?? 0) + 1)
  console.warn(`Unys, commande pas encore traduite : ${command} (${missing.get(command)} fois)`)
}
