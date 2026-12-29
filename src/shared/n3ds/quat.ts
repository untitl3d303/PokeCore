// Quaternions et matrices 3x4 (lignes) pour poser un squelette.
import type { Vec3, Vec4 } from './types'

export function quatMul(a: Vec4, b: Vec4): Vec4 {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]
}

/** angles d'Euler : X appliqué en premier, puis Y, puis Z */
export function fromEuler([x, y, z]: Vec3): Vec4 {
  const qx: Vec4 = [Math.sin(x / 2), 0, 0, Math.cos(x / 2)]
  const qy: Vec4 = [0, Math.sin(y / 2), 0, Math.cos(y / 2)]
  const qz: Vec4 = [0, 0, Math.sin(z / 2), Math.cos(z / 2)]
  return quatMul(qz, quatMul(qy, qx))
}

/** vecteur « axe multiplié par le demi-angle » (rotations des mouvements) */
export function fromAxisHalfAngle([x, y, z]: Vec3): Vec4 {
  const h = Math.hypot(x, y, z)
  if (h < 1e-8) return [0, 0, 0, 1]
  const s = Math.sin(h) / h
  return [x * s, y * s, z * s, Math.cos(h)]
}

/** matrice 3x4 (12 nombres, ligne par ligne) : échelle, puis rotation, puis translation */
export function compose(out: Float32Array, at: number, s: Vec3, q: Vec4, t: Vec3): void {
  const [x, y, z, w] = q
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z
  out[at] = (1 - 2 * (yy + zz)) * s[0]
  out[at + 1] = 2 * (xy - wz) * s[1]
  out[at + 2] = 2 * (xz + wy) * s[2]
  out[at + 3] = t[0]
  out[at + 4] = 2 * (xy + wz) * s[0]
  out[at + 5] = (1 - 2 * (xx + zz)) * s[1]
  out[at + 6] = 2 * (yz - wx) * s[2]
  out[at + 7] = t[1]
  out[at + 8] = 2 * (xz - wy) * s[0]
  out[at + 9] = 2 * (yz + wx) * s[1]
  out[at + 10] = (1 - 2 * (xx + yy)) * s[2]
  out[at + 11] = t[2]
}

/** out = a * b (matrices 3x4) ; out peut être distinct de a et b seulement */
export function multiply(out: Float32Array, o: number, a: Float32Array, i: number, b: Float32Array, j: number): void {
  for (let r = 0; r < 3; r++) {
    const a0 = a[i + r * 4], a1 = a[i + r * 4 + 1], a2 = a[i + r * 4 + 2]
    for (let c = 0; c < 4; c++) out[o + r * 4 + c] = a0 * b[j + c] + a1 * b[j + 4 + c] + a2 * b[j + 8 + c] + (c === 3 ? a[i + r * 4 + 3] : 0)
  }
}

export function invert(out: Float32Array, o: number, m: Float32Array, i: number): void {
  const a = m[i], b = m[i + 1], c = m[i + 2], d = m[i + 4], e = m[i + 5], f = m[i + 6], g = m[i + 8], h = m[i + 9], k = m[i + 10]
  const A = e * k - f * h, B = f * g - d * k, C = d * h - e * g
  const det = a * A + b * B + c * C || 1e-12
  const r = [A, c * h - b * k, b * f - c * e, B, a * k - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det)
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) out[o + row * 4 + col] = r[row * 3 + col]
    out[o + row * 4 + 3] = -(r[row * 3] * m[i + 3] + r[row * 3 + 1] * m[i + 7] + r[row * 3 + 2] * m[i + 11])
  }
}
