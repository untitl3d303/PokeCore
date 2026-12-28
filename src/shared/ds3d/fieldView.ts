// Vue d'exploration : à partir de la caméra (fieldCamera) et de la taille de l'écran, ce qu'il faut dessiner. Calcul pur ;
// la couche WebGL (renderer/game/unysFieldGl) envoie le résultat sans rien décider. Tout est donné par rapport à l'œil :
// les cartes sont grandes, les nombres de la carte graphique ne le sont pas. Aucun objet neuf à chaque image.
import type { FieldCam } from './fieldCamera'

export interface FieldFrame {
  matrix: Float32Array // 4x4 en colonnes, pour des positions comptées depuis l'œil
  eye: Float64Array
  right: Float64Array
  up: Float64Array
  front: Float64Array
  kx: number // un sur la tangente du demi-angle, par axe
  ky: number
  za: number // profondeur écrite : za - zb / distance
  zb: number
  near: number
  far: number
  planes: Float64Array // six plans (a b c d) comptés depuis l'œil, positifs dedans
  w: number
  h: number
}

export const newFieldFrame = (): FieldFrame => ({
  matrix: new Float32Array(16), eye: new Float64Array(3), right: new Float64Array(3), up: new Float64Array(3), front: new Float64Array(3),
  kx: 1, ky: 1, za: 1, zb: 1, near: 1, far: 1024, planes: new Float64Array(24), w: 1, h: 1
})

function plane(f: FieldFrame, i: number, x: number, y: number, z: number, d: number): void {
  const o = i * 4
  const { right: r, up: u, front: n, planes: p } = f
  for (let k = 0; k < 3; k++) p[o + k] = r[k] * x + u[k] * y + n[k] * z
  p[o + 3] = d
}

const CONSOLE = 256 / 192

/** Prépare une image. L'angle vertical est celui de la ROM : un écran large voit plus sur les côtés. */
export function aimField(f: FieldFrame, cam: FieldCam, w: number, h: number): void {
  const { eye, right: r, up: u, front: n, matrix: m } = f
  let len = 0
  for (let k = 0; k < 3; k++) {
    eye[k] = cam.eye[k]
    n[k] = cam.target[k] - cam.eye[k]
    len += n[k] * n[k]
  }
  len = Math.sqrt(len) || 1
  for (let k = 0; k < 3; k++) n[k] /= len
  // droite = avant x haut du monde ; regard à la verticale : le nord reste en haut
  const flat = Math.hypot(n[0], n[2])
  r[0] = flat > 1e-6 ? -n[2] / flat : 1
  r[1] = 0
  r[2] = flat > 1e-6 ? n[0] / flat : 0
  u[0] = r[1] * n[2] - r[2] * n[1]
  u[1] = r[2] * n[0] - r[0] * n[2]
  u[2] = r[0] * n[1] - r[1] * n[0]
  f.w = w
  f.h = h
  // fenêtre plus étroite que la console (moitié d'écran) : on garde sa largeur de vue, le reste se voit en hauteur
  f.ky = Math.min(1, w / h / CONSOLE) / Math.tan(cam.fov)
  f.kx = (f.ky * h) / w
  f.near = cam.near
  f.far = cam.far
  f.za = (cam.far + cam.near) / (cam.far - cam.near)
  f.zb = (2 * cam.far * cam.near) / (cam.far - cam.near)
  for (let k = 0; k < 3; k++) {
    m[k * 4] = r[k] * f.kx
    m[k * 4 + 1] = u[k] * f.ky
    m[k * 4 + 2] = n[k] * f.za
    m[k * 4 + 3] = n[k]
  }
  m[12] = m[13] = m[15] = 0
  m[14] = -f.zb
  plane(f, 0, f.kx, 0, 1, 0)
  plane(f, 1, -f.kx, 0, 1, 0)
  plane(f, 2, 0, f.ky, 1, 0)
  plane(f, 3, 0, -f.ky, 1, 0)
  plane(f, 4, 0, 0, 1, -f.near)
  plane(f, 5, 0, 0, -1, f.far)
}

/** Une boîte (coins en unités du monde) touche-t-elle la vue, élargie de `margin` ? */
export function boxInField(f: FieldFrame, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, margin = 0): boolean {
  const { planes: p, eye: e } = f
  for (let o = 0; o < 24; o += 4) {
    const a = p[o]
    const b = p[o + 1]
    const c = p[o + 2]
    const d = a * ((a > 0 ? x1 : x0) - e[0]) + b * ((b > 0 ? y1 : y0) - e[1]) + c * ((c > 0 ? z1 : z0) - e[2]) + p[o + 3]
    if (d < -margin * Math.hypot(a, b, c)) return false
  }
  return true
}

const BELOW = 220 // ce qu'un bloc peut montrer sous et sur le héros, avant de l'avoir lu
const ABOVE = 260

/** Blocs à avoir en mémoire autour de la vue, du plus proche au plus loin : [bx, bz, bx, bz...] dans `out`. */
export function fieldWanted(f: FieldFrame, target: ArrayLike<number>, block: number, width: number, height: number, margin: number, out: number[]): void {
  out.length = 0
  const reach = f.far + margin
  const lo = (v: number): number => Math.max(0, Math.floor((v - reach) / block))
  const x1 = Math.min(width - 1, Math.floor((f.eye[0] + reach) / block))
  const z1 = Math.min(height - 1, Math.floor((f.eye[2] + reach) / block))
  for (let bz = lo(f.eye[2]); bz <= z1; bz++)
    for (let bx = lo(f.eye[0]); bx <= x1; bx++) {
      if (!boxInField(f, bx * block, target[1] - BELOW, bz * block, (bx + 1) * block, target[1] + ABOVE, (bz + 1) * block, margin)) continue
      const far = (x: number, z: number): number => Math.hypot((x + 0.5) * block - target[0], (z + 0.5) * block - target[2])
      let i = out.length
      while (i > 0 && far(out[i - 2], out[i - 1]) > far(bx, bz)) i -= 2
      out.splice(i, 0, bx, bz)
    }
}

/** Point du monde -> pixel de l'image (0,0 en haut à gauche) ; faux s'il est derrière la caméra. */
export function projectField(f: FieldFrame, x: number, y: number, z: number, out: Float64Array): boolean {
  const dx = x - f.eye[0]
  const dy = y - f.eye[1]
  const dz = z - f.eye[2]
  const v = dx * f.front[0] + dy * f.front[1] + dz * f.front[2]
  if (v < f.near) return false
  out[0] = (((dx * f.right[0] + dy * f.right[1] + dz * f.right[2]) * f.kx) / v + 1) * 0.5 * f.w
  out[1] = (1 - ((dx * f.up[0] + dy * f.up[1] + dz * f.up[2]) * f.ky) / v) * 0.5 * f.h
  out[2] = v
  return true
}

export * from './fieldWorld'
