// Nuage de sommets d'un combattant posé sur le terrain : de quoi savoir ce qu'il cache à l'écran.
import type { Model, Motion } from '../../../../shared/n3ds/types'
import { Animator } from '../animator'
import { centroid } from '../monData'
import type { Vec3 } from '../types'

const POINTS = 2500

/** sommets du modèle en attente (première image), dans ses propres unités */
export function cloudOf(model: Model, motions: (Motion | null)[]): Vec3[] {
  const animator = new Animator(model, motions, () => 0.5)
  animator.blink = false
  animator.play(0, { fade: 0 })
  animator.seek(0)
  const meshes = model.meshes.filter((m) => !animator.hidden(m.name))
  const total = meshes.reduce((s, m) => s + m.subMeshes.reduce((n, sub) => n + sub.vertexCount, 0), 0)
  const step = Math.max(1, Math.ceil(total / POINTS))
  const points: Vec3[] = []
  for (const mesh of meshes) for (const sub of mesh.subMeshes) centroid(sub, animator.skin, step, (x, y, z) => points.push([x, y, z]))
  return points
}

/** le nuage à sa place : agrandi, tourné autour de la verticale, déplacé */
export function placed(cloud: Vec3[], position: Vec3, yaw: number, scale: number): Vec3[] {
  const [s, c] = [Math.sin(yaw) * scale, Math.cos(yaw) * scale]
  return cloud.map(([x, y, z]) => [position[0] + x * c + z * s, position[1] + y * scale, position[2] - x * s + z * c])
}
