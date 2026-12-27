// La caméra du terrain appliquée à la carte figée : le sol est un plan, l'image de départ est celle de la caméra
// normale. On calcule la correspondance (projective) d'un point de l'écran vers un point de cette image.
import { FIELD_CAM, type Cam } from './types'

type V = [number, number, number]
const rad = (a: number): number => (a / 0x10000) * 2 * Math.PI
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

export const focal = (fov: number): number => 96 / Math.tan(rad(fov))

function frame(cam: Cam): { pos: V; f: V; r: V; u: V } {
  const [p, y] = [rad(cam.pitch), rad(cam.yaw)]
  const f: V = [-Math.cos(p) * Math.sin(y), -Math.sin(p), -Math.cos(p) * Math.cos(y)]
  const r: V = [Math.cos(y), 0, -Math.sin(y)]
  const u: V = [-Math.sin(p) * Math.sin(y), Math.cos(p), -Math.sin(p) * Math.cos(y)]
  return { pos: [-f[0] * cam.d, -f[1] * cam.d, -f[2] * cam.d], f, r, u }
}

export interface Warp {
  /** Matrice 3 x 3 : écran (x, y depuis le centre) -> image de départ. */
  m: number[]
  /** Un pixel voit le sol si b0*x + b1*y + b2 < 0. */
  below: V
}

/** null : la caméra est passée sous le sol, rien n'est visible. */
export function warp(cam: Cam): Warp | null {
  if (cam.d < 8) return null
  const to = frame(cam)
  const from = frame(FIELD_CAM)
  const F = focal(cam.fov)
  // direction du regard pour le pixel (x, y), colonne par colonne
  const dirs: V[] = [to.r, [-to.u[0], -to.u[1], -to.u[2]], [to.f[0] * F, to.f[1] * F, to.f[2] * F]]
  const d = sub(to.pos, from.pos)
  const F0 = focal(FIELD_CAM.fov)
  const cols = dirs.map((dir): V => {
    const q: V = [dir[1] * d[0] - to.pos[1] * dir[0], dir[1] * d[1] - to.pos[1] * dir[1], dir[1] * d[2] - to.pos[1] * dir[2]]
    return [F0 * dot(q, from.r), -F0 * dot(q, from.u), dot(q, from.f)]
  })
  return { m: [0, 1, 2].flatMap((row) => cols.map((c) => c[row])), below: [dirs[0][1], dirs[1][1], dirs[2][1]] }
}

export function apply(w: Warp, x: number, y: number): [number, number] | null {
  if (w.below[0] * x + w.below[1] * y + w.below[2] >= 0) return null
  const z = w.m[6] * x + w.m[7] * y + w.m[8]
  return [(w.m[0] * x + w.m[1] * y + w.m[2]) / z, (w.m[3] * x + w.m[4] * y + w.m[5]) / z]
}
