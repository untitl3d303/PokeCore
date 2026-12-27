// Caméra des scripts d'Unys (commandes 319 à 328) : prise de contrôle, glissade vers un angle, une distance et un point,
// retour, secousse. Calcul pur ; unités de la ROM (65536 = un tour, 16 = une case, 30 images par seconde). La courbe est
// droite (chaque valeur avance d'autant à chaque image) et les angles prennent le plus court chemin.
import { FIELD_TURN, newFieldCam, type FieldCam } from './fieldCamera'

export const CAM_FPS = 30
const MIN_FLAT = 0x200 / 4096
// rang des valeurs : angles, distance, demi-angle, point visé, décalage du regard
const [PITCH, YAW, DIST, FOV, TX, OX, SIZE] = [0, 1, 2, 3, 4, 7, 10]
/** Ce qu'une glissade change, dans l'ordre des drapeaux de la ROM (archive des positions toutes faites). */
export const CAM_ALL = 0b111111
const [F_OFFSET, F_PITCH, F_YAW, F_DIST, F_FOV, F_TARGET] = [1, 2, 4, 8, 16, 32]
export const CAM_MOVE = F_PITCH | F_YAW | F_DIST | F_TARGET
const bitOf = [F_PITCH, F_YAW, F_DIST, F_FOV, F_TARGET, F_TARGET, F_TARGET, F_OFFSET, F_OFFSET, F_OFFSET]

export interface CamShake { x: number; y: number; period: number; steps: number; decayX: number; decayY: number; start: number; interval: number }

export class FieldScriptCam {
  active = false
  bound = true // le point visé suit le héros
  private now = new Float64Array(SIZE)
  private from = new Float64Array(SIZE)
  private to = new Float64Array(SIZE)
  private base = new Float64Array(SIZE) // à la prise de contrôle : là où « retour » ramène
  private live = new Float64Array(SIZE) // la caméra ordinaire de cette image
  private normal: FieldCam = newFieldCam()
  private offset = [0, 0, 0] // décalage du regard de la zone
  private flags = 0
  private frames = 0
  private start = 0
  private moving = false
  private toLive = false
  private shaking: (CamShake & { start0: number; frames: number }) | null = null

  /** La caméra ordinaire, avant toute commande : à appeler à chaque image. */
  follow(cam: FieldCam, offset: ArrayLike<number>): void {
    const n = this.normal
    for (let k = 0; k < 3; k++) {
      n.eye[k] = cam.eye[k]
      n.target[k] = cam.target[k]
      this.offset[k] = offset[k]
    }
    n.fov = cam.fov
    this.read(this.live)
  }

  private read(out: Float64Array): void {
    const { eye, target, fov } = this.normal
    for (let k = 0; k < 3; k++) {
      out[OX + k] = this.offset[k]
      out[TX + k] = target[k] - this.offset[k]
    }
    const dx = eye[0] - out[TX]
    const dy = eye[1] - out[TX + 1]
    const dz = eye[2] - out[TX + 2]
    out[DIST] = Math.hypot(dx, dy, dz)
    out[PITCH] = Math.atan2(dy, Math.hypot(dx, dz)) / FIELD_TURN
    out[YAW] = Math.atan2(dx, dz) / FIELD_TURN
    out[FOV] = fov / FIELD_TURN
  }

  on(): void {
    if (this.active) return
    this.active = true
    this.bound = true
    this.moving = false
    this.now.set(this.live)
    this.base.set(this.live)
  }

  off(): void {
    this.active = this.moving = false
    this.bound = true
  }

  reset(): void {
    this.off()
    this.shaking = null
  }

  private go(frames: number, flags: number, ms: number): void {
    this.from.set(this.now)
    this.flags = flags
    this.frames = frames
    this.start = ms
    this.moving = true
    if (frames <= 0) this.step(ms)
  }

  /** Vers un angle, une distance et un point du monde, en `frames` images du jeu. */
  move(pitch: number, yaw: number, distance: number, x: number, y: number, z: number, frames: number, flags: number, ms: number): void {
    this.on()
    this.step(ms)
    this.to.set(this.now)
    this.to[PITCH] = pitch
    this.to[YAW] = yaw
    this.to[DIST] = distance
    this.to[TX] = x
    this.to[TX + 1] = y
    this.to[TX + 2] = z
    this.toLive = false
    this.go(frames, flags, ms)
  }

  /** Retour à la vue d'avant la prise de contrôle, ou (`live`) aux réglages du lieu autour du héros. */
  back(frames: number, live: boolean, ms: number): void {
    if (!this.active || frames <= 0) return
    this.step(ms)
    this.toLive = live
    this.to.set(live ? this.live : this.base)
    this.go(frames, CAM_ALL, ms)
  }

  shake(s: CamShake, ms: number): void {
    if (s.period > 0 && s.steps > 0) this.shaking = { ...s, start0: ms, frames: s.period * s.steps }
  }
  get shakes(): boolean {
    return this.shaking !== null
  }

  /** Images du jeu avant la fin de la glissade. */
  left(ms: number): number {
    return this.moving ? Math.max(0, this.frames - ((ms - this.start) * CAM_FPS) / 1000) : 0
  }

  private step(ms: number): void {
    if (!this.moving) return
    const frame = this.frames <= 0 ? 0 : Math.min(this.frames, Math.floor(((ms - this.start) * CAM_FPS) / 1000 + 1e-6))
    const k = this.frames <= 0 ? 1 : frame / this.frames
    if (this.toLive) this.to.set(this.live)
    for (let i = 0; i < SIZE; i++) {
      if (!(this.flags & bitOf[i])) continue
      let d = this.to[i] - this.from[i]
      if (i === PITCH || i === YAW || i === FOV) d -= Math.round(d / 65536) * 65536
      this.now[i] = this.from[i] + d * k
    }
    if (k >= 1) this.moving = false
  }

  /** Écarte la vue ordinaire `cam` au profit de celle des scripts, secousse comprise. */
  apply(cam: FieldCam, ms: number): void {
    if (this.active) {
      this.step(ms)
      const v = this.now
      // le point suivi écrase celui des glissades
      if (this.bound) for (let k = 0; k < 3; k++) v[TX + k] = this.live[TX + k]
      const p = v[PITCH] * FIELD_TURN
      const a = v[YAW] * FIELD_TURN
      const flat = Math.max(MIN_FLAT, Math.abs(Math.cos(p)))
      const d = v[DIST] / Math.hypot(flat, Math.sin(p))
      cam.eye[0] = v[TX] + Math.sin(a) * flat * d
      cam.eye[1] = v[TX + 1] + Math.sin(p) * d
      cam.eye[2] = v[TX + 2] + Math.cos(a) * flat * d
      for (let k = 0; k < 3; k++) cam.target[k] = v[TX + k] + v[OX + k]
      cam.fov = v[FOV] * FIELD_TURN
      cam.far = Math.max(cam.far, v[DIST] * 3)
    }
    this.tremble(cam, ms)
  }

  private tremble(cam: FieldCam, ms: number): void {
    const s = this.shaking
    if (!s) return
    const frame = 1 + Math.floor(((ms - s.start0) * CAM_FPS) / 1000 + 1e-6)
    if (frame >= s.frames) {
      this.shaking = null
      return
    }
    // l'amplitude faiblit après `start` périodes, de `decay` toutes les `interval` images, sans descendre sous 1
    const late = s.start && s.interval > 0 ? Math.max(0, Math.floor((frame - s.start * s.period) / s.interval)) : 0
    const wave = Math.sin(((frame % s.period) / s.period) * 2 * Math.PI)
    const x = (late ? Math.max(1, s.x - late * s.decayX) : s.x) * wave
    const y = (late ? Math.max(1, s.y - late * s.decayY) : s.y) * wave
    cam.eye[0] += x
    cam.target[0] += x
    cam.eye[1] += y
    cam.target[1] += y
  }
}
