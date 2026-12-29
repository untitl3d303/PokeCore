// Angle de vue d'où les combattants d'en face restent visibles : un géant de notre côté peut en cacher un depuis
// le plan habituel. On essaie des angles de plus en plus écartés (tournés, puis de plus haut) et on prend le premier
// qui laisse voir assez de chaque adversaire. Calcul pur, à nous.
import { basis, screenOf, type View } from './camera'
import type { Vec3 } from '../types'

export interface Angle {
  yaw: number
  pitch: number
}

/** part d'un adversaire qu'on accepte de voir cachée */
export const HIDDEN_OK = 0.25
/** cases de l'image (16:9), assez grosses pour que des sommets voisins fassent une surface pleine */
const COLS = 64
const ROWS = 36
const YAWS = [0, 0.14, -0.14, 0.28, -0.28, 0.44, -0.44, 0.6, -0.6]
const PITCHES = [0, 0.09, 0.18, 0.28]
/** du plus proche du plan habituel au plus éloigné */
const OFFSETS = YAWS.flatMap((yaw) => PITCHES.map((pitch) => ({ yaw, pitch }))).sort((a, b) => Math.abs(a.yaw) + a.pitch - (Math.abs(b.yaw) + b.pitch))

/** cases occupées par un nuage de points, avec la profondeur la plus proche dans chacune */
function cells(cloud: Vec3[], view: View, at: Angle, fov: number, aspect: number): Map<number, number> {
  const out = new Map<number, number>()
  const { back } = basis(at.yaw, at.pitch)
  for (const p of cloud) {
    const s = screenOf(p, view, at.yaw, at.pitch, fov, aspect)
    if (!s) continue
    const i = Math.floor(((s[0] + 1) / 2) * COLS)
    const j = Math.floor(((s[1] + 1) / 2) * ROWS)
    if (i < 0 || i >= COLS || j < 0 || j >= ROWS) continue
    const depth = -(p[0] * back[0] + p[1] * back[1] + p[2] * back[2])
    const key = j * COLS + i
    if (depth < (out.get(key) ?? Infinity)) out.set(key, depth)
  }
  return out
}

/** la plus grande part cachée d'un adversaire par les nôtres placés devant lui (0 à 1) */
export function hiddenShare(near: Vec3[][], far: Vec3[][], view: View, at: Angle, fov: number, aspect: number): number {
  const front = near.map((c) => cells(c, view, at, fov, aspect))
  let worst = 0
  for (const cloud of far) {
    const seen = cells(cloud, view, at, fov, aspect)
    let hidden = 0
    for (const [key, depth] of seen) if (front.some((f) => (f.get(key) ?? Infinity) < depth)) hidden++
    if (seen.size) worst = Math.max(worst, hidden / seen.size)
  }
  return worst
}

/**
 * `fit` : le cadrage réel (interface comprise), sinon on jugerait une autre image que celle montrée.
 * `current` : l'angle en cours, gardé tant qu'il convient (la caméra ne doit pas sauter à chaque menu).
 */
export function clearView(near: Vec3[][], far: Vec3[][], base: Angle, current: Angle | null, fov: number, aspect: number, fit: (at: Angle) => View): Angle {
  if (!near.length || !far.length) return base
  let best = base
  let least = Infinity
  const angles = OFFSETS.map((o) => ({ yaw: base.yaw + o.yaw, pitch: base.pitch + o.pitch }))
  for (const at of current ? [current, ...angles] : angles) {
    const share = hiddenShare(near, far, fit(at), at, fov, aspect)
    if (share <= HIDDEN_OK) return at
    if (share < least - 0.02) [best, least] = [at, share]
  }
  return best
}
