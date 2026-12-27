// Caméra d'exploration de la 5e génération : où elle est et ce qu'elle regarde quand le héros est à un endroit donné.
// Calcul pur, sans objet neuf à chaque image ; les réglages viennent de la ROM (main/nds/gen5/gen5FieldCamera).
// Repère : unités du jeu (une case = 16) depuis le coin nord-ouest de la matrice, y vers le haut, z vers le sud.

export const FIELD_TURN = (2 * Math.PI) / 65536 // les angles de la ROM comptent 65536 par tour

export interface FieldSetup {
  distance: number
  pitch: number // 65536 = un tour
  yaw: number
  fov: number // demi-angle vertical, en 65536e de tour
  near: number
  far: number
  wBuffer?: boolean // profondeur en distance (brouillard)
  follow: boolean // suit le héros ; `target` est alors un décalage de la cible
  target: [number, number, number]
}

/** Limite de la cible (ou de l'œil) : un rectangle ou un disque dont elle ne sort pas. */
export type FieldBound =
  | { shape: 'rect'; eye: boolean; x0: number; z0: number; x1: number; z1: number }
  | { shape: 'circle'; eye: boolean; x: number; z: number; radius: number; from: number; to: number }

export interface FieldPose {
  pitch: number
  yaw: number
  distance: number
  shift: [number, number, number] | null // décalage de la cible ; null : celui de la zone
  fov: number | null
}

/** Endroit d'une zone où la caméra change à mesure qu'on avance. */
export type FieldArea =
  | { shape: 'rect'; x: number; z: number; w: number; h: number; along: 'x' | 'z'; start: FieldPose; end: FieldPose } // en cases
  | { shape: 'ring'; x: number; y: number; z: number; r0: number; r1: number; from: number; to: number; pitch: number; distance: number }

export interface FieldRailCamera {
  kind: number
  params: number[] // tels que dans la ROM (positions et distances en 4096e)
}
export interface FieldRailLine {
  camera: number // -1 : aucune, la dernière reste
  from: number // caméras des deux bouts
  to: number
  path: number[] // x y z du milieu de la ligne, à pas réguliers, d'un bout à l'autre
  key: number // flèche qui avance vers `to` : 1 haut, 2 droite, 3 bas, 4 gauche
  half: number // demi-largeur, en unités
}

export interface FieldCameraData {
  setup: FieldSetup
  bounds: FieldBound[]
  areas: FieldArea[]
  rails: { cameras: FieldRailCamera[]; lines: FieldRailLine[] } | null
}

export interface FieldCam {
  eye: Float64Array
  target: Float64Array
  fov: number // demi-angle vertical, en radians
  near: number
  far: number
}
export const newFieldCam = (): FieldCam => ({ eye: new Float64Array(3), target: new Float64Array(3), fov: 0.35, near: 1, far: 1024 })

const FX = 4096
const MIN_FLAT = 0x200 / FX
const TILE = 16

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Angle entre deux autres, par le plus court chemin. */
const mixTurn = (a: number, b: number, t: number): number => {
  const d = (((b - a) % 65536) + 65536 + 32768) % 65536 - 32768
  return a + d * t
}

const base = new Float64Array(3)

function limit(bounds: FieldBound[], eye: boolean, v: Float64Array): void {
  for (const b of bounds) {
    if (b.eye !== eye) continue
    if (b.shape === 'rect') {
      v[0] = Math.max(b.x0, Math.min(b.x1, v[0]))
      v[2] = Math.max(b.z0, Math.min(b.z1, v[2]))
      continue
    }
    const dx = v[0] - b.x
    const dz = v[2] - b.z
    const far = Math.hypot(dx, dz)
    const angle = (Math.atan2(dx, dz) / FIELD_TURN + 65536) % 65536
    let to = angle
    if (b.from !== b.to) {
      if (b.from > b.to) {
        if (b.to < angle && b.from >= angle) to = angle - b.to > b.from - angle ? b.from : b.to
      } else to = Math.max(b.from, Math.min(b.to, angle))
    }
    const r = Math.min(far, b.radius)
    if (to === angle && r === far) continue
    v[0] = b.x + Math.sin(to * FIELD_TURN) * r
    v[2] = b.z + Math.cos(to * FIELD_TURN) * r
  }
}

/** Œil à une distance de `base`, dans la direction des deux angles ; le décalage ne bouge que la cible. */
function turned(d: FieldCameraData, out: FieldCam, pitch: number, yaw: number, distance: number, sx: number, sy: number, sz: number): void {
  limit(d.bounds, false, base)
  const p = pitch * FIELD_TURN
  const a = yaw * FIELD_TURN
  const flat = Math.max(MIN_FLAT, Math.abs(Math.cos(p)))
  const n = Math.hypot(flat, Math.sin(p))
  out.eye[0] = base[0] + (Math.sin(a) * flat * distance) / n
  out.eye[1] = base[1] + (Math.sin(p) * distance) / n
  out.eye[2] = base[2] + (Math.cos(a) * flat * distance) / n
  limit(d.bounds, true, out.eye)
  out.target[0] = base[0] + sx
  out.target[1] = base[1] + sy
  out.target[2] = base[2] + sz
}

function orbit(s: number[], out: FieldCam, hx: number, hz: number, pitch: number, distance: number, x: number, y: number, z: number): void {
  const n = Math.hypot(hx - x, hz - z) || 1
  const flat = Math.cos(pitch * FIELD_TURN) * distance
  out.target[0] = x + s[0]
  out.target[1] = y + s[1]
  out.target[2] = z + s[2]
  out.eye[0] = x + ((hx - x) / n) * flat
  out.eye[1] = y + Math.sin(pitch * FIELD_TURN) * distance
  out.eye[2] = z + ((hz - z) / n) * flat
}

/** Endroit des rails le plus proche du dernier point cherché. */
const spot = { line: 0, t: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }
function nearest(lines: FieldRailLine[], x: number, y: number, z: number): void {
  let best = Infinity
  for (let l = 0; l < lines.length; l++) {
    const p = lines[l].path
    for (let i = 0; i + 5 < p.length; i += 3) {
      const ux = p[i + 3] - p[i]
      const uy = p[i + 4] - p[i + 1]
      const uz = p[i + 5] - p[i + 2]
      const n = ux * ux + uy * uy + uz * uz
      const k = n ? Math.max(0, Math.min(1, ((x - p[i]) * ux + (y - p[i + 1]) * uy + (z - p[i + 2]) * uz) / n)) : 0
      const qx = p[i] + ux * k
      const qy = p[i + 1] + uy * k
      const qz = p[i + 2] + uz * k
      const far = (x - qx) ** 2 + (y - qy) ** 2 + (z - qz) ** 2
      if (far >= best) continue
      best = far
      spot.line = l
      spot.t = (i / 3 + k) / (p.length / 3 - 1)
      spot.x = qx
      spot.y = qy
      spot.z = qz
      spot.dx = ux
      spot.dy = uy
      spot.dz = uz
    }
  }
}

/** Réglages d'un bout pour le mélange le long de la ligne. Un bout d'une autre nature (un œil et une cible là où la ligne
 * attend des angles, ou l'inverse) laisse la place à l'autre bout, sinon à la ligne. */
const end = (c: FieldRailCamera | undefined, other: FieldRailCamera | undefined, line: FieldRailCamera): number[] => {
  const fixed = (k: FieldRailCamera): boolean => k.kind === 3 || k.kind === 4
  if (c && fixed(c) === fixed(line)) return c.params
  return other && fixed(other) === fixed(line) ? other.params : line.params
}

/** Les vingt sortes de caméra des lieux à rails ; faux : la ligne n'en impose pas. */
function railCam(d: FieldCameraData, x: number, y: number, z: number, out: FieldCam): boolean {
  const { cameras, lines } = d.rails!
  if (!lines.length) return false
  nearest(lines, x, y, z)
  const line = lines[spot.line]
  const cam = cameras[line.camera]
  if (!cam) return false
  const p = cam.params
  const a = end(cameras[line.from], cameras[line.to], cam)
  const b = end(cameras[line.to], cameras[line.from], cam)
  const t = spot.t
  const s = d.setup.target
  const at = (k: number): number => p[k] / FX
  const two = (k: number): number => mix(a[k], b[k], t) / FX
  base[0] = x
  base[1] = y
  base[2] = z
  const centre = (): void => {
    base[0] = spot.x
    base[1] = spot.y
    base[2] = spot.z
  }
  switch (cam.kind) {
    case 0: // même écart partout
      for (let k = 0; k < 3; k++) {
        out.eye[k] = base[k] + at(k)
        out.target[k] = base[k] + s[k]
      }
      return true
    case 15:
      centre() // puis comme 1
    // eslint-disable-next-line no-fallthrough
    case 1:
      turned(d, out, p[0], p[1], at(2), s[0], s[1], s[2])
      return true
    case 16:
      centre()
    // eslint-disable-next-line no-fallthrough
    case 2:
    case 14:
      turned(d, out, mixTurn(a[0], b[0], t), mixTurn(a[1], b[1], t), two(2), s[0], s[1], s[2])
      return true
    case 3:
    case 4:
      for (let k = 0; k < 3; k++) {
        out.eye[k] = cam.kind === 3 ? at(k) : two(k)
        out.target[k] = (cam.kind === 3 ? at(k + 3) : two(k + 3)) + s[k]
      }
      return true
    case 5:
      orbit(s, out, x, z, mix(a[0], b[0], t), two(1), a[2] / FX, a[3] / FX, a[4] / FX)
      return true
    case 6:
      orbit(s, out, x, z, p[0], at(1), at(2), at(3), at(4))
      return true
    case 7:
      orbit(s, out, x, z, p[0], at(1), mix(p[2], p[5], t) / FX, mix(p[3], p[6], t) / FX, mix(p[4], p[7], t) / FX)
      return true
    case 8:
      turned(d, out, p[0], Math.atan2(x - at(2), z - at(3)) / FIELD_TURN, at(1), s[0], s[1], s[2])
      return true
    case 9:
    case 10:
    case 11: {
      if (cam.kind === 11) centre()
      const slope = cam.kind === 10 ? Math.atan2(-spot.dy, Math.hypot(spot.dx, spot.dz)) / FIELD_TURN : 0
      turned(d, out, p[1] + slope, Math.atan2(-spot.dx, -spot.dz) / FIELD_TURN + p[0], at(2), s[0], s[1], s[2])
      return true
    }
    case 12:
    case 13: { // celle d'un des bouts, regardant ce bout
      const q = line.path
      const i = cam.kind === 12 ? 0 : q.length - 3
      const e = cam.kind === 12 ? a : b
      base[0] = q[i]
      base[1] = q[i + 1]
      base[2] = q[i + 2]
      turned(d, out, e[0], e[1], e[2] / FX, s[0], s[1], s[2])
      return true
    }
    case 17:
    case 19:
      turned(d, out, p[0], p[1], at(2), at(3), at(4), at(5))
      return true
    case 18:
      turned(d, out, mixTurn(a[0], b[0], t), mixTurn(a[1], b[1], t), two(2), two(3), two(4), two(5))
      return true
  }
  return false
}

/** Vue quand le héros (ou le point suivi) est en (x, y, z). */
export function fieldCamera(d: FieldCameraData, x: number, y: number, z: number, out: FieldCam): void {
  const s = d.setup
  out.fov = s.fov * FIELD_TURN
  out.near = s.near
  out.far = s.far
  for (const a of d.areas) { // un disque l'emporte même sur la caméra des rails
    if (a.shape !== 'ring') continue
    const far = Math.hypot(x - a.x, z - a.z)
    if (far < a.r0 || far >= a.r1) continue
    const angle = (Math.atan2(x - a.x, z - a.z) / FIELD_TURN + 65536) % 65536
    if (a.to < a.from ? angle > a.to && angle < a.from : angle < a.from || angle >= a.to) continue
    orbit(s.target, out, x, z, a.pitch, a.distance, a.x, a.y, a.z)
    return
  }
  if (d.rails && railCam(d, x, y, z, out)) return
  const follow = s.follow
  base[0] = follow ? x : s.target[0]
  base[1] = follow ? y : s.target[1]
  base[2] = follow ? z : s.target[2]
  const [sx, sy, sz] = follow ? s.target : ZERO
  const tx = Math.floor((x - TILE / 2) / TILE + 1e-6)
  const tz = Math.floor((z - TILE / 2) / TILE + 1e-6)
  for (const a of d.areas) {
    if (a.shape === 'ring') continue
    if (tx < a.x || tz < a.z || tx >= a.x + a.w || tz >= a.z + a.h) continue
    const t = a.along === 'x' ? ((x - TILE / 2) / TILE - a.x) / a.w : ((z - TILE / 2) / TILE - a.z) / a.h
    const p = a.start
    const q = a.end
    const shift = p.shift && q.shift
    if (p.fov !== null && q.fov !== null) out.fov = mix(p.fov, q.fov, t) * FIELD_TURN
    const k = (n: 0 | 1 | 2, old: number): number => (shift ? mix(p.shift![n], q.shift![n], t) : old)
    turned(d, out, mix(p.pitch, q.pitch, t), mix(p.yaw, q.yaw, t), mix(p.distance, q.distance, t), k(0, sx), k(1, sy), k(2, sz))
    return
  }
  turned(d, out, s.pitch, s.yaw, s.distance, sx, sy, sz)
}
const ZERO: [number, number, number] = [0, 0, 0]
