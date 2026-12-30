// Ce que le lecteur d'effets doit savoir des {#Mon} en scène : leurs places et leurs points mesurés.
import type { Actor, Actors } from '../../../../shared/n3ds/effectTypes'
import type { Scene3DEngine } from '../engine'
import type { Mon } from '../mon'
import type { Vec3 } from '../types'

export interface EffectTargets {
  /** identifiant (engine.addMon) du {#Mon} qui agit */
  attacker: string
  /** les cibles (une ou plusieurs ; vide : l'effet se joue sur l'attaquant) */
  defenders: string[]
}

export function actorOf(mon: Mon): Actor {
  const scale = mon.place.scale
  return {
    position: [...mon.place.position] as Vec3,
    yaw: mon.place.yaw,
    height: mon.bounds.height * scale,
    radius: mon.bounds.radius * scale * 0.7,
    center: mon.anchorWorld('center'),
    head: mon.anchorWorld('head'),
    mouth: mon.anchorWorld('mouth')
  }
}

/** plusieurs cibles : on vise leur milieu (la console joue une seule animation pour les attaques de zone) */
export function groupOf(actors: Actor[]): Actor {
  if (actors.length === 1) return actors[0]
  const mean = (pick: (a: Actor) => Vec3): Vec3 => [0, 1, 2].map((k) => actors.reduce((s, a) => s + pick(a)[k], 0) / actors.length) as Vec3
  return {
    position: mean((a) => a.position),
    height: Math.max(...actors.map((a) => a.height)),
    radius: Math.max(...actors.map((a) => a.radius ?? 0)),
    center: mean((a) => a.center!),
    head: mean((a) => a.head!),
    mouth: mean((a) => a.mouth!)
  }
}

export function actorsOf(engine: Scene3DEngine, targets: EffectTargets): Actors | null {
  const attacker = engine.mon(targets.attacker)
  if (!attacker) return null
  const defenders = targets.defenders.flatMap((id) => engine.mon(id) ?? [])
  return { attacker: actorOf(attacker), defender: groupOf((defenders.length ? defenders : [attacker]).map(actorOf)) }
}
