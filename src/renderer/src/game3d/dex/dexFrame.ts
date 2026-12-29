// Cadrage de la fiche : le {#Mon} centré, aussi grand que possible, et entier pendant le mouvement joué.
import type { Model, Motion } from '@shared/n3ds/types'
import { Animator } from '../animator'
import { centroid } from '../monData'
import type { Vec3 } from '../types'

/** directions réparties sur la sphère : on ne garde, pour chacune, que le sommet le plus loin */
const DIRECTIONS: Vec3[] = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 96
  const r = Math.sqrt(1 - y * y)
  const a = i * 2.39996323
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
const SAMPLES = 16

/** les sommets extrêmes du {#Mon} sur toute la durée d'un mouvement : de quoi le cadrer sous n'importe quel angle */
export function extremePoints(model: Model, motions: (Motion | null)[], slot: number): Vec3[] {
  const animator = new Animator(model, motions, () => 0.5)
  animator.blink = false
  if (!animator.play(slot, { fade: 0 })) animator.play(0, { fade: 0 })
  const length = motions[animator.slot]?.frames ?? 0
  const best = DIRECTIONS.map(() => -Infinity)
  const points: Vec3[] = []
  for (let s = 0; s < (length ? SAMPLES : 1); s++) {
    animator.seek((length * s) / SAMPLES)
    for (const mesh of model.meshes) {
      if (animator.hidden(mesh.name)) continue
      for (const sub of mesh.subMeshes)
        centroid(sub, animator.skin, 2, (x, y, z) => {
          for (let k = 0; k < DIRECTIONS.length; k++) {
            const d = DIRECTIONS[k]
            const v = x * d[0] + y * d[1] + z * d[2]
            if (v > best[k]) {
              best[k] = v
              points[k] = [x, y, z]
            }
          }
        })
    }
  }
  return points.filter(Boolean)
}

export interface Framing {
  target: Vec3
  distance: number
}

/** la cible et la distance qui font tenir les points dans `fill` de la vue (caméra en orbite, ouverture verticale `fov`) */
export function frame(points: Vec3[], yaw: number, pitch: number, fov: number, aspect: number, fill = 0.88): Framing {
  if (!points.length) return { target: [0, 50, 0], distance: 400 }
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw)
  const back: Vec3 = [sy * cp, sp, cy * cp]
  const right: Vec3 = [cy, 0, -sy]
  const up: Vec3 = [-sy * sp, cp, -cy * sp]
  const tanV = Math.tan(fov / 2) * fill
  const tanH = tanV * aspect
  const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const target: Vec3 = [0, 1, 2].map((k) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2) as Vec3
  let distance = 0
  for (let turn = 0; turn < 6; turn++) {
    const seen = points.map((p) => {
      const q: Vec3 = [p[0] - target[0], p[1] - target[1], p[2] - target[2]]
      return [dot(q, right), dot(q, up), dot(q, back)]
    })
    distance = Math.max(...seen.map(([x, y, z]) => z + Math.max(Math.abs(x) / tanH, Math.abs(y) / tanV)))
    // recentre ce qu'on voit : les points proches paraissent plus grands que les lointains
    const u = seen.map(([x, , z]) => x / (distance - z))
    const v = seen.map(([, y, z]) => y / (distance - z))
    const du = ((Math.max(...u) + Math.min(...u)) / 2) * distance
    const dv = ((Math.max(...v) + Math.min(...v)) / 2) * distance
    for (let k = 0; k < 3; k++) target[k] += right[k] * du + up[k] * dv
  }
  return { target, distance }
}
