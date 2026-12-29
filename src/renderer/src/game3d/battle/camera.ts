// Cadrage de combat (calcul pur) : garde la direction de vue choisie et recule ou avance juste ce qu'il faut pour
// que toutes les boîtes (les deux camps) tiennent dans la partie libre de l'image.
import type { Vec3 } from '../types'

export interface Box {
  min: Vec3
  max: Vec3
}

/** bords de la zone à remplir, en coordonnées d'image de -1 à 1 */
export interface Frame {
  left: number
  right: number
  bottom: number
  top: number
}

export interface View {
  target: Vec3
  distance: number
}

const corners = (b: Box): Vec3[] =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]] as Vec3)

/** boîte exacte d'un nuage de points */
export function hullOf(cloud: Vec3[]): Box {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of cloud)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k])
      max[k] = Math.max(max[k], p[k])
    }
  return { min, max }
}

export function basis(yaw: number, pitch: number): { right: Vec3; up: Vec3; back: Vec3 } {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
  return { right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp], back: [sy * cp, sp, cy * cp] }
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** position à l'image (-1 à 1) d'un point du monde ; null derrière la caméra */
export function screenOf(p: Vec3, view: View, yaw: number, pitch: number, fov: number, aspect: number): [number, number] | null {
  const { right, up, back } = basis(yaw, pitch)
  const d: Vec3 = [p[0] - view.target[0], p[1] - view.target[1], p[2] - view.target[2]]
  const depth = view.distance - dot(d, back)
  if (depth <= 1) return null
  const t = Math.tan(fov / 2)
  return [dot(d, right) / (depth * t * aspect), dot(d, up) / (depth * t)]
}

/**
 * `covered` : rectangles de l'image cachés par l'interface ; aucun combattant ne doit passer dessous. Impossible à
 * tenir (fenêtre minuscule) : on les oublie et on garde le cadre.
 */
export function fitCamera(boxes: Box[], yaw: number, pitch: number, fov: number, aspect: number, frame: Frame, minDistance = 300, covered: Frame[] = []): View {
  if (covered.length && boxes.length) {
    const view = fitAround(boxes, yaw, pitch, fov, aspect, frame, minDistance, covered)
    if (view) return view
  }
  const points = boxes.flatMap(corners)
  if (!points.length) return { target: [0, 80, 0], distance: minDistance }
  const { right, up } = basis(yaw, pitch)
  const view: View = { target: [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length) as Vec3, distance: minDistance }
  const bounds = (): [number, number, number, number] => {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of points) {
      const s = screenOf(p, view, yaw, pitch, fov, aspect) ?? [99, 99]
      ;[x0, x1, y0, y1] = [Math.min(x0, s[0]), Math.max(x1, s[0]), Math.min(y0, s[1]), Math.max(y1, s[1])]
    }
    return [x0, x1, y0, y1]
  }
  const tan = Math.tan(fov / 2)
  for (let turn = 0; turn < 12; turn++) {
    // la plus petite distance à laquelle la largeur et la hauteur tiennent
    let [near, far] = [minDistance, 60000]
    for (let i = 0; i < 40; i++) {
      view.distance = (near + far) / 2
      const [x0, x1, y0, y1] = bounds()
      if (x1 - x0 <= frame.right - frame.left && y1 - y0 <= frame.top - frame.bottom) far = view.distance
      else near = view.distance
    }
    view.distance = far
    // puis recentrer dans la zone
    const [x0, x1, y0, y1] = bounds()
    const dx = ((x0 + x1) / 2 - (frame.left + frame.right) / 2) * view.distance * tan * aspect
    const dy = ((y0 + y1) / 2 - (frame.bottom + frame.top) / 2) * view.distance * tan
    view.target = [0, 1, 2].map((k) => view.target[k] + right[k] * dx + up[k] * dy) as Vec3
  }
  return view
}

/**
 * Taille montrée (à nous) : les tout petits sont un peu grandis, les géants réduits, pour que les deux camps restent
 * lisibles. `size` = plus grande dimension du modèle posé.
 */
export function sizeScale(size: number): number {
  if (size <= 0) return 1
  // continu à 110 : un modèle de 15 est montré à 62, Pikachu (51) à 80
  if (size < 110) return (55 + size * 0.5) / size
  if (size > 240) return (240 + (size - 240) * 0.28) / size
  return 1
}

const SHIFTS = 16

/** la plus petite distance à laquelle un décalage de l'image dégage tous les combattants ; null s'il n'y en a pas */
function fitAround(boxes: Box[], yaw: number, pitch: number, fov: number, aspect: number, frame: Frame, minDistance: number, covered: Frame[]): View | null {
  const groups = boxes.map(corners)
  const all = groups.flat()
  const center = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length) as Vec3
  const { right, up } = basis(yaw, pitch)
  const tan = Math.tan(fov / 2)
  const rects = (view: View): Frame[] =>
    groups.map((points) => {
      const r = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity }
      for (const p of points) {
        const [x, y] = screenOf(p, view, yaw, pitch, fov, aspect) ?? [99, 99]
        r.left = Math.min(r.left, x)
        r.right = Math.max(r.right, x)
        r.bottom = Math.min(r.bottom, y)
        r.top = Math.max(r.top, y)
      }
      return r
    })
  const free = (r: Frame): boolean =>
    r.left >= frame.left - 0.005 && r.right <= frame.right + 0.005 && r.bottom >= frame.bottom - 0.005 && r.top <= frame.top + 0.005 &&
    covered.every((c) => r.right <= c.left || r.left >= c.right || r.top <= c.bottom || r.bottom >= c.top)
  const at = (distance: number): View | null => {
    const seen = rects({ target: center, distance })
    const [x0, x1] = [Math.min(...seen.map((r) => r.left)), Math.max(...seen.map((r) => r.right))]
    const [y0, y1] = [Math.min(...seen.map((r) => r.bottom)), Math.max(...seen.map((r) => r.top))]
    const [ax, bx, ay, by] = [frame.left - x0, frame.right - x1, frame.bottom - y0, frame.top - y1]
    if (ax > bx + 0.02 || ay > by + 0.02) return null
    // décalages essayés du plus proche du centre au plus lointain
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2]
    const tries: [number, number][] = []
    for (let i = 0; i <= SHIFTS; i++) for (let j = 0; j <= SHIFTS; j++) tries.push([ax + ((bx - ax) * i) / SHIFTS, ay + ((by - ay) * j) / SHIFTS])
    tries.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))
    for (const [dx, dy] of tries) {
      const sx = dx * distance * tan * aspect
      const sy = dy * distance * tan
      const view: View = { target: [0, 1, 2].map((k) => center[k] - right[k] * sx - up[k] * sy) as Vec3, distance }
      if (rects(view).every(free)) return view
    }
    return null
  }
  let [near, far] = [minDistance, 30000]
  let found = at(far)
  if (!found) return null
  for (let i = 0; i < 18; i++) {
    const middle = (near + far) / 2
    const view = at(middle)
    if (view) [found, far] = [view, middle]
    else near = middle
  }
  return found
}
