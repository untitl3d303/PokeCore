// Partenaire d'Unys (personnage qui suit le joueur d'une carte à l'autre) : ajouté à la carte où l'on arrive.
import type { MapData, ObjectEvent } from './maps'
import { UNYS_PAIR, UNYS_PARTNER } from './unysFlags'

export interface UnysPartner {
  zone: number // zone où il est habitant, et son numéro là-bas
  actor: number
  script: number // numéro du script qu'il prend en suivant
  object: ObjectEvent // lui, quand il suit : un personnage à part, comme dans la ROM
  follow: number // script d'arrivée qui le place derrière le joueur
}

/** La carte avec le partenaire du moment ; sans, la même qu'à l'origine. Rejouable sur la même carte. */
export function unysWithPartner(map: MapData, zone: number, vars: Record<number, number>): MapData {
  const home = (vars[UNYS_PAIR.zone] ?? 0) - 1
  const active = map.unysPartners?.find((q) => q.zone === home && q.actor === vars[UNYS_PAIR.actor] && q.script === vars[UNYS_PAIR.script])
  const p = active ?? map.unysPartners?.find((q) => q.zone === zone) // celui qui peut le devenir ici attend, caché
  const objects = map.objects.filter((o) => o.localId !== UNYS_PARTNER)
  if (p) objects.push({ ...p.object })
  return { ...map, objects, events: { ...map.events, scripts: { ...map.events.scripts, resume: p?.follow ?? map.events.scripts.resume } } }
}
