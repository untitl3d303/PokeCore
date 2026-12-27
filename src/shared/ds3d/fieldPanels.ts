// Personnages et effets de la vue en 3D : des panneaux tournés vers la caméra, comme dans le jeu d'origine. Leur image fait
// face à l'écran, mais leur profondeur est celle d'une planche debout à leurs pieds : un mur derrière eux ne leur coupe pas
// la tête, un mur devant les cache. Sous les pieds (ombre peinte), la profondeur est celle du sol.
import type { FieldFrame } from './fieldView'

export const PIXEL = 28 / 32 // un pixel d'image, en unités : une image de 32 couvre 28 unités (réglage du jeu)
export const PANEL_FLOATS = 10 // position 4 (avant division), texture 2, couleur et opacité 4
const PER_QUAD = 6
const LIFT = 1.5 // vers la caméra, pour ne pas trembler avec le sol

export interface PanelRun {
  texture: number // rang donné par l'appelant
  first: number // sommets
  count: number
}

/** Un panneau, en unités : pose au sol, puis l'image autour de ce point. */
export interface Panel {
  x: number
  y: number
  z: number
  row: number // z de la planche debout qui donne la profondeur
  left: number
  right: number
  bottom: number // sous 0 : sous les pieds
  top: number
  u0: number
  v0: number
  u1: number
  v1: number
  r: number
  g: number
  b: number
  a: number
  texture: number
  over: boolean // toujours visible (nom d'un ami, bulle)
}
export const newPanel = (): Panel => ({ x: 0, y: 0, z: 0, row: 0, left: 0, right: 0, bottom: 0, top: 0, u0: 0, v0: 0, u1: 1, v1: 1, r: 1, g: 1, b: 1, a: 1, texture: 0, over: false })

export class FieldPanels {
  data = new Float32Array(PANEL_FLOATS * PER_QUAD * 64)
  vertices = 0
  /** Suites de même texture, dans l'ordre reçu ; les `over` premières suites sont dans le décor, les autres par-dessus. */
  runs: PanelRun[] = []
  size = 0
  over = 0
  private overStarted = false

  begin(): void {
    this.vertices = this.size = this.over = 0
    this.overStarted = false
  }

  /** À appeler dans l'ordre d'affichage, les panneaux « toujours visibles » en dernier. */
  add(f: FieldFrame, p: Panel): void {
    const dx = p.x - f.eye[0]
    const dy = p.y - f.eye[1]
    const dz = p.z - f.eye[2]
    const v = dx * f.front[0] + dy * f.front[1] + dz * f.front[2]
    if (v < f.near || v > f.far) return
    const vx = dx * f.right[0] + dy * f.right[1] + dz * f.right[2]
    const vy = dx * f.up[0] + dy * f.up[1] + dz * f.up[2]
    // hors de l'écran
    if ((vx + p.right) * f.kx < -v || (vx + p.left) * f.kx > v || (vy + p.top) * f.ky < -v || (vy + p.bottom) * f.ky > v) return
    if (p.over !== this.overStarted) {
      this.overStarted = p.over
      if (p.over) this.over = this.size
    }
    const last = this.runs[this.size - 1]
    let run = this.size > (p.over ? this.over : 0) && last.texture === p.texture ? last : null
    if (!run) {
      run = this.runs[this.size] ??= { texture: 0, first: 0, count: 0 }
      run.texture = p.texture
      run.first = this.vertices
      run.count = 0
      this.size++
    }
    if (!p.over) this.over = this.size
    const cut = p.bottom < 0 && p.top > 0
    const before = this.vertices
    if (cut) {
      const mid = p.v1 + ((p.v0 - p.v1) * -p.bottom) / (p.top - p.bottom)
      this.quad(f, p, vx, vy, v, dy, dz + p.row - p.z, dx, 0, p.top, p.v0, mid)
      this.quad(f, p, vx, vy, v, dy, dz + p.row - p.z, dx, p.bottom, 0, mid, p.v1)
    } else this.quad(f, p, vx, vy, v, dy, dz + p.row - p.z, dx, p.bottom, p.top, p.v0, p.v1)
    run.count += this.vertices - before
  }

  private quad(f: FieldFrame, p: Panel, vx: number, vy: number, v: number, groundY: number, rowZ: number, dx: number, low: number, high: number, vTop: number, vLow: number): void {
    const need = (this.vertices + PER_QUAD) * PANEL_FLOATS
    if (need > this.data.length) {
      const more = new Float32Array(this.data.length * 2)
      more.set(this.data)
      this.data = more
    }
    const zTop = depthAt(f, v, vy + high, dx, groundY, rowZ)
    const zLow = depthAt(f, v, vy + low, dx, groundY, rowZ)
    this.vertex(f, p, vx + p.left, vy + high, zTop, v, p.u0, vTop)
    this.vertex(f, p, vx + p.left, vy + low, zLow, v, p.u0, vLow)
    this.vertex(f, p, vx + p.right, vy + low, zLow, v, p.u1, vLow)
    this.vertex(f, p, vx + p.left, vy + high, zTop, v, p.u0, vTop)
    this.vertex(f, p, vx + p.right, vy + low, zLow, v, p.u1, vLow)
    this.vertex(f, p, vx + p.right, vy + high, zTop, v, p.u1, vTop)
  }

  private vertex(f: FieldFrame, p: Panel, x: number, y: number, z: number, w: number, u: number, v: number): void {
    const d = this.data
    let o = this.vertices++ * PANEL_FLOATS
    d[o++] = x * f.kx
    d[o++] = y * f.ky
    d[o++] = z
    d[o++] = w
    d[o++] = u
    d[o++] = v
    d[o++] = p.r
    d[o++] = p.g
    d[o++] = p.b
    d[o] = p.a
  }
}

/**
 * Profondeur à écrire (avant division par `v`) pour un point du panneau à la hauteur d'écran `py` : celle de la planche
 * debout ou celle du sol, la plus proche des deux, au même endroit de l'écran.
 */
function depthAt(f: FieldFrame, v: number, py: number, dx: number, dy: number, dz: number): number {
  const { front: n, up: u } = f
  const flat = Math.hypot(n[0], n[2])
  const k = py / v
  let t = v
  if (flat > 0.05) {
    const hx = n[0] / flat
    const hz = n[2] / flat
    const slope = flat + k * (hx * u[0] + hz * u[2])
    const upright = slope > 0.05 ? (hx * dx + hz * dz) / slope : v
    const fall = n[1] + k * u[1]
    const ground = fall < -0.05 ? dy / fall : Infinity
    t = Math.min(upright, ground > 0 ? ground : Infinity)
  }
  t = Math.max(f.near, Math.min(f.far, t - LIFT))
  return (f.za - f.zb / t) * v
}
