// Lieux à rails d'Unys en 3D. La carte est faite de cases placées là où passent les lignes : une case est donc déjà un point
// 3D. Ici : quelle case voisine donne la flèche appuyée, et la caméra entre rails et cases. Calcul pur.
import { fieldCamera, newFieldCam, type FieldCam, type FieldCameraData, type FieldRailLine } from './fieldCamera'

const TILE = 16
const LEVEL = 40 // plus loin en hauteur : un autre étage
const MARGIN = 9 // au-delà de la largeur d'une ligne, la case reste la sienne
const BLEND = 48 // des rails aux cases, la caméra passe de l'une à l'autre sur cette distance
const AHEAD = 0.38 // cosinus : une case voisine « va » dans le sens voulu
const DRIFT = 0.3 // prix d'un écart au milieu de la ligne, par case
const VECTORS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]

/** Endroit d'une ligne le plus proche d'un point : distance à plat, sens de la ligne et écart signé (+ à droite). */
export interface RailSpot {
  far: number
  dx: number
  dz: number
  off: number
}
export const newRailSpot = (): RailSpot => ({ far: Infinity, dx: 0, dz: -1, off: 0 })

export function railSpot(line: FieldRailLine, x: number, y: number, z: number, out: RailSpot): boolean {
  const p = line.path
  out.far = Infinity
  for (let i = 0; i + 5 < p.length; i += 3) {
    const ux = p[i + 3] - p[i]
    const uz = p[i + 5] - p[i + 2]
    const n = ux * ux + uz * uz
    if (!n) continue
    const k = Math.max(0, Math.min(1, ((x - p[i]) * ux + (z - p[i + 2]) * uz) / n))
    if (Math.abs(y - (p[i + 1] + (p[i + 4] - p[i + 1]) * k)) >= LEVEL) continue
    const rx = x - p[i] - ux * k
    const rz = z - p[i + 2] - uz * k
    const far = Math.hypot(rx, rz)
    if (far >= out.far) continue
    const len = Math.sqrt(n)
    out.far = far
    out.dx = ux / len
    out.dz = uz / len
    out.off = (rz * ux - rx * uz) / len
  }
  return out.far < Infinity
}

/** Ce qu'on trouve en partant d'une case dans un des quatre sens : 0 bloqué, 1 libre, 2 sortie à prendre. */
export type RailProbe = (dx: number, dy: number) => number

const spot = newRailSpot()
const next = newRailSpot()

/**
 * Sens de la carte (0 haut, 1 droite, 2 bas, 3 gauche) pour une flèche (mêmes rangs) depuis la case de milieu (x, y, z).
 * Le long de la route, comme dans le jeu d'origine : la flèche de la ligne (`key`) avance, son opposée recule. Un premier
 * appui qui irait à l'envers de l'écran (`look` : regard de la caméra, x y z) est retourné ; touche tenue, on continue
 * dans le même sens (`last` : sens du pas précédent avec la même flèche), même quand la route ou la caméra tournent. En
 * travers de la route : la case qui va de ce côté de l'écran. -1 : la case n'est sur aucune ligne.
 */
export function railStep(lines: readonly FieldRailLine[], x: number, y: number, z: number, key: number, probe: RailProbe, last = -1, look: ArrayLike<number> | null = null): number {
  let own: FieldRailLine | null = null
  let close = Infinity
  for (const line of lines) {
    if (!railSpot(line, x, y, z, spot) || spot.far > line.half + MARGIN) continue
    const share = spot.far / (line.half + MARGIN)
    if (share < close) {
      close = share
      own = line
    }
  }
  if (!own) return -1
  let best = -1
  let score = -Infinity
  let straight = key
  for (const line of lines) {
    if (!railSpot(line, x, y, z, spot) || spot.far > line.half + MARGIN) continue
    const turn = (key - (line.key - 1)) & 3 // 0 avant, 1 à droite, 2 arrière, 3 à gauche
    let vx = turn === 0 ? spot.dx : turn === 1 ? -spot.dz : turn === 2 ? -spot.dx : spot.dz
    let vz = turn === 0 ? spot.dz : turn === 1 ? spot.dx : turn === 2 ? -spot.dz : -spot.dx
    const n = look ? Math.hypot(look[0], look[2]) || 1 : 1
    const fx = look ? look[0] / n : 0
    const fz = look ? look[2] / n : -1
    const sx = key === 0 ? fx : key === 1 ? -fz : key === 2 ? -fx : fz
    const sz = key === 0 ? fz : key === 1 ? fx : key === 2 ? -fz : -fx
    if (turn & 1) {
      if (look) {
        vx = sx
        vz = sz
      }
    } else if (last >= 0 ? vx * VECTORS[last][0] + vz * VECTORS[last][1] < -AHEAD : look !== null && vx * sx + vz * sz < -0.5) {
      vx = -vx
      vz = -vz
    }
    if (line === own) straight = Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 1 : 3) : vz > 0 ? 2 : 0
    for (let d = 0; d < 4; d++) {
      const [ax, az] = VECTORS[d]
      const dot = ax * vx + az * vz
      if (dot < AHEAD || (last >= 0 && d === ((last + 2) & 3))) continue
      const open = probe(ax, az)
      if (!open) continue
      let value = dot + (open === 2 ? 1 : 0) - (line === own ? 0 : 0.25)
      // en biais : la marche en escalier suit le milieu de la ligne
      if (!(turn & 1) && railSpot(line, x + ax * TILE, y, z + az * TILE, next)) value -= (DRIFT * Math.abs(next.off - spot.off)) / TILE
      if (value > score) {
        score = value
        best = d
      }
    }
  }
  if (best >= 0) return best
  return last >= 0 && straight === ((last + 2) & 3) ? last : straight
}

const without = new WeakMap<FieldCameraData, FieldCameraData>()
const grid = newFieldCam()

/** `fieldCamera`, avec dans les zones à cases et rails la caméra des cases dès qu'on quitte les lignes, en douceur. */
export function railFieldCamera(d: FieldCameraData, x: number, y: number, z: number, out: FieldCam): void {
  fieldCamera(d, x, y, z, out)
  if (!d.rails) return
  let far = Infinity
  for (const line of d.rails.lines) if (railSpot(line, x, y, z, spot)) far = Math.min(far, spot.far - line.half - MARGIN)
  if (far <= 0 || far === Infinity) return
  let flat = without.get(d)
  if (!flat) without.set(d, (flat = { ...d, rails: null }))
  fieldCamera(flat, x, y, z, grid)
  const t = Math.min(1, far / BLEND)
  for (let k = 0; k < 3; k++) {
    out.eye[k] += (grid.eye[k] - out.eye[k]) * t
    out.target[k] += (grid.target[k] - out.target[k]) * t
  }
  out.fov += (grid.fov - out.fov) * t
}

const JUMP = 10 // unités d'écart par image : au-delà, la caméra a changé d'un coup
const FADE = 0.88

/** Adoucit les changements brusques de caméra (autre ligne) : l'écart est rattrapé en quelques images. */
export class FieldEase {
  private raw = new Float64Array(6) // œil et cible moins le héros, à l'image d'avant
  private off = new Float64Array(6)
  private started = false

  reset(): void {
    this.started = false
    this.off.fill(0)
  }

  apply(cam: FieldCam, x: number, y: number, z: number): void {
    const { raw, off } = this
    let jump = false
    for (let i = 0; i < 6; i++) {
      const v = (i < 3 ? cam.eye[i] : cam.target[i - 3]) - (i % 3 === 0 ? x : i % 3 === 1 ? y : z)
      if (this.started && Math.abs(v - raw[i]) > JUMP) jump = true
    }
    for (let i = 0; i < 6; i++) {
      const at = i < 3 ? cam.eye : cam.target
      const v = at[i % 3] - (i % 3 === 0 ? x : i % 3 === 1 ? y : z)
      off[i] = (off[i] + (jump ? raw[i] - v : 0)) * FADE
      raw[i] = v
      at[i % 3] += off[i]
    }
    this.started = true
  }
}
