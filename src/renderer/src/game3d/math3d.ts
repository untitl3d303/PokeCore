// Matrices 4x4 en colonnes (ordre attendu par WebGL) et vecteurs.
import type { Vec3 } from './types'

export function perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fov / 2)
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0])
}

/** vue d'une caméra qui tourne autour de sa cible */
export function orbit(yaw: number, pitch: number, distance: number, target: Vec3): Float32Array {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const x: Vec3 = [cy, 0, -sy]
  const y: Vec3 = [-sy * sp, cp, -cy * sp]
  const z: Vec3 = [sy * cp, sp, cy * cp]
  const dot = (a: Vec3): number => a[0] * target[0] + a[1] * target[1] + a[2] * target[2]
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z) - distance, 1])
}

export function mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return out
}

export function transform(m: Float32Array, p: Vec3): [number, number, number, number] {
  return [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) as [number, number, number, number]
}

/** placement d'un {#Mon} : échelle, rotation verticale, position */
export function placement(position: Vec3, yaw: number, scale: number): Float32Array {
  const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale
  return new Float32Array([c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, position[0], position[1], position[2], 1])
}
