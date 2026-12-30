// Points d'un {#Mon} visés par les commandes. Les décalages du jeu supposent l'attaquant côté -z regardant +z ;
// ils sont tournés selon les vraies places (« yawOf »).
// Numéros de points : 0 et 15 au sol, 2 bouche, 5 milieu du corps (établis) ; 4 et 6 la tête, 16 la place
// actuelle, les autres au milieu (supposé).
import type { Actor, Actors, Side } from './effectTypes'
import type { Vec3 } from './types'

export const DEFAULT_ACTORS: Actors = {
  attacker: { position: [0, 0, -200], height: 150 },
  defender: { position: [0, 0, 200], height: 150 }
}

/**
 * Angle de l'axe attaquant -> défenseur (0 : vers +z) ; les décalages du jeu sont tournés d'autant. Sans cible (les
 * deux au même endroit), celui où regarde le lanceur : vers le camp d'en face.
 */
export function yawOf(actors: Actors): number {
  const x = actors.defender.position[0] - actors.attacker.position[0], z = actors.defender.position[2] - actors.attacker.position[2]
  return Math.hypot(x, z) < 1 ? (actors.attacker.yaw ?? 0) : Math.atan2(x, z)
}

export const turn = (v: Vec3, yaw: number): Vec3 => {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]
}

export function anchor(actors: Actors, side: Side, point: number, moved: Vec3): Vec3 {
  const actor: Actor = side === 1 ? actors.defender : actors.attacker
  const [x, y, z] = actor.position
  const ahead = turn([0, 0, side === 1 ? -1 : 1], yawOf(actors))
  const toward = (k: number): Vec3 => [x + ahead[0] * actor.height * k, y, z + ahead[2] * actor.height * k]
  let p: Vec3
  if (point === 0 || point === 15 || point === 16) p = [x, y, z]
  else if (point === 2) p = actor.mouth ?? [toward(0.25)[0], y + actor.height * 0.7, toward(0.25)[2]]
  else if (point === 4 || point === 6) p = actor.head ?? [x, y + actor.height * 0.9, z]
  else p = actor.center ?? [x, y + actor.height * 0.5, z]
  return [p[0] + moved[0], p[1] + moved[1], p[2] + moved[2]]
}
