// Arène d'Unionpolis : salles noires, faisceau de lampe du joueur et des dresseurs. Le modèle du faisceau et ses
// tables viennent de la ROM (main/nds/gen4/gen4GymLamp) ; ici la forme du faisceau et son dessin. Logique pure.
import type { UvShift } from './ds3d/anim'
import { GYM_LIFT } from './sinnohGymArt'

export type Vec = [number, number, number]

export interface GymLamp {
  pos: number[] // x y z par sommet, 3 sommets par triangle
  uv: number[]
  tex: { w: number; h: number; rgba: string } // base64
  shift: UvShift[] // glissement de la texture, une valeur par image
  // par sens (haut, bas, gauche, droite) : angles ; puis par nombre de cases libres (0 à 5) : taille et place
  turn: Vec[]
  scale: Vec[][]
  offset: Vec[][]
  fog: [number, number] // force du noir sur 128 : avant et après le badge
}

export const LAMP_DIRS = ['up', 'down', 'left', 'right'] as const
export type LampDir = (typeof LAMP_DIRS)[number]
export const PLAYER_REACH = 2 // cases éclairées par le joueur ; un dresseur éclaire aussi loin qu'il voit
export const LAMP_HEIGHT = 16 // le faisceau part au-dessus du sol
export const FOG_COLOR = 0x080808 // (1, 1, 1) sur 31
const STEPS = 10 // le faisceau s'allonge ou se raccourcit par dixièmes de case
const TILE = 16

export interface LampPose { dir: number; scale: Vec; offset: Vec }

/**
 * Forme du faisceau. `free` : cases libres devant (jusqu'à `reach`) ; `gap` : distance en pixels jusqu'à ce qui
 * l'arrête, qui change pendant un pas (sans effet si rien ne l'arrête).
 */
export function lampPose(lamp: GymLamp, dir: number, free: number, reach: number, gap: number): LampPose {
  const last = lamp.scale[dir].length - 1
  if (free >= reach) {
    const n = Math.min(free, last)
    return { dir, scale: lamp.scale[dir][n], offset: lamp.offset[dir][n] }
  }
  const from = Math.max(0, Math.min(reach, Math.abs(Math.trunc(gap / TILE))) - 1)
  const rest = gap % TILE
  const to = Math.max(0, Math.min(reach, from + Math.sign(rest)))
  const k = Math.min(1, Math.floor(Math.abs(rest) / Math.floor((TILE * 4096) / STEPS) * 4096) / STEPS)
  const mix = (t: Vec[]): Vec => {
    const [a, b] = [t[Math.min(from, last)], t[Math.min(to, last)]]
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  }
  return { dir, scale: mix(lamp.scale[dir]), offset: mix(lamp.offset[dir]) }
}

// taille, puis rotations autour de x, y et z dans cet ordre
function placed(lamp: GymLamp, pose: LampPose): Float64Array {
  const [a, b, c] = lamp.turn[pose.dir].map((d) => (d * Math.PI) / 180)
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)]
  const out = new Float64Array(lamp.pos.length)
  for (let i = 0; i < out.length; i += 3) {
    const x = lamp.pos[i] * pose.scale[0]
    const y0 = lamp.pos[i + 1] * pose.scale[1]
    const z0 = lamp.pos[i + 2] * pose.scale[2]
    const y = y0 * ca - z0 * sa
    const z1 = y0 * sa + z0 * ca
    const x1 = x * cb + z1 * sb
    out[i] = x1 * cc - y * sc + pose.offset[0]
    out[i + 1] = x1 * sc + y * cc + pose.offset[1] + LAMP_HEIGHT
    out[i + 2] = -x * sb + z1 * cb + pose.offset[2]
  }
  return out
}

const wrap = (t: number, size: number): number => ((Math.floor(t) % size) + size) % size

/**
 * Dessine le faisceau dans une image carrée de côté `size`, le personnage (centre de sa case) au milieu.
 * `mask` reçoit la même silhouette, pleine : sous le faisceau, le décor n'est pas dans le noir.
 */
export function drawLamp(lamp: GymLamp, tex: Uint8Array, pose: LampPose, frame: number, size: number, color: Uint8ClampedArray, mask: Uint8ClampedArray): void {
  color.fill(0)
  mask.fill(0)
  const p = placed(lamp, pose)
  const [su, sv, du, dv] = lamp.shift[Math.floor(frame) % lamp.shift.length] ?? [1, 1, 0, 0]
  const near = new Float32Array(size * size).fill(-Infinity)
  const { w, h } = lamp.tex
  const mid = size / 2
  for (let i = 0; i < p.length; i += 9) {
    const X = [p[i] + mid, p[i + 3] + mid, p[i + 6] + mid]
    const H = [p[i + 1], p[i + 4], p[i + 7]]
    const Y = [2, 5, 8].map((o, k) => p[i + o] - GYM_LIFT * H[k] + mid)
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])
    if (Math.abs(area) < 1e-6) continue
    const x1 = Math.min(size - 1, Math.floor(Math.max(...X)))
    const y1 = Math.min(size - 1, Math.floor(Math.max(...Y)))
    const t = (i / 9) * 6
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= x1; x++) {
        const b = ((x + 0.5 - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y + 0.5 - Y[0])) / area
        const g = ((X[1] - X[0]) * (y + 0.5 - Y[0]) - (x + 0.5 - X[0]) * (Y[1] - Y[0])) / area
        const a = 1 - b - g
        if (a < -1e-7 || b < -1e-7 || g < -1e-7) continue
        // un seul voile par point : la paroi la plus proche, l'autre ne s'ajoute pas
        const at = y * size + x
        const high = a * H[0] + b * H[1] + g * H[2]
        if (high <= near[at]) continue
        const u = wrap(((a * lamp.uv[t] + b * lamp.uv[t + 2] + g * lamp.uv[t + 4]) * su + du) * w + 1e-4, w)
        const v = wrap(((a * lamp.uv[t + 1] + b * lamp.uv[t + 3] + g * lamp.uv[t + 5]) * sv + dv) * h + 1e-4, h)
        const o = (v * w + u) * 4
        if (!tex[o + 3]) continue
        near[at] = high
        for (let k = 0; k < 4; k++) color[at * 4 + k] = tex[o + k]
        mask[at * 4 + 3] = 255
      }
  }
}

/** Côté de l'image qui contient un faisceau de cette portée, dans tous les sens. */
export const lampSize = (lamp: GymLamp, reach: number): number => {
  const n = Math.min(reach, lamp.scale[0].length - 1)
  return 2 * (Math.max(...lamp.offset.flatMap((d) => d.slice(0, n + 1).flatMap((v) => v.map(Math.abs)))) + 2 * LAMP_HEIGHT)
}
