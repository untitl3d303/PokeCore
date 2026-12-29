// Méga-Évolution : la caméra de la séquence est réglée pour un {#Mon} moyen. Un grand ou un volant sortirait du
// cadre : on la recule et on la décale juste assez pour le voir en entier (à nous : la console n'est pas lue là).
import type { Mon } from '../mon'
import type { Vec3 } from '../types'

/** part de l'écran que le {#Mon} peut occuper */
const ROOM = 0.94

export function fitCamera(eye: Vec3, target: Vec3, mon: Mon, fov: number, aspect: number): void {
  const along = target.map((v, k) => v - eye[k]) as Vec3
  const length = Math.hypot(...along) || 1
  const forward = along.map((v) => v / length) as Vec3
  const flat = Math.hypot(forward[0], forward[2]) || 1
  const right: Vec3 = [-forward[2] / flat, 0, forward[0] / flat]
  const up: Vec3 = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]]
  const center = mon.anchorWorld('center')
  const tall = mon.bounds.height * mon.place.scale * 0.55
  // la pose de l'instant peut dresser la tête bien au-dessus de la pose au repos
  const top = Math.max(center[1] + tall, mon.anchorWorld('head')[1] + tall * 0.35), low = center[1] - tall
  center[1] = (top + low) / 2
  const to = center.map((v, k) => v - eye[k]) as Vec3
  const dot = (a: Vec3): number => a[0] * to[0] + a[1] * to[1] + a[2] * to[2]
  const half = [(mon.bounds.radius * mon.place.scale * 0.8), (top - low) / 2]
  const tan = [Math.tan(fov / 2) * aspect * ROOM, Math.tan(fov / 2) * ROOM]
  const depth = dot(forward)
  const back = Math.max(0, half[0] / tan[0] - depth, half[1] / tan[1] - depth)
  const shift = [right, up].map((axis, i) => {
    const off = dot(axis), room = (depth + back) * tan[i]
    return Math.min(Math.max(0, off + half[i] - room), off - half[i] + room)
  })
  for (let k = 0; k < 3; k++) {
    const move = right[k] * shift[0] + up[k] * shift[1]
    eye[k] += move - forward[k] * back
    target[k] += move
  }
}
