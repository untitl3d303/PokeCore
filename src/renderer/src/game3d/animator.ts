// Lecture des mouvements d'un {#Mon} : pose des os avec fondu entre deux mouvements, matières animées,
// pièces masquées, clignement des yeux. Calcul pur (essais dans animator.test.ts).
import { sampleTrack } from '../../../shared/n3ds/pose'
import { compose, fromAxisHalfAngle, fromEuler, invert, multiply } from '../../../shared/n3ds/quat'
import type { BoneTrack, Model, Motion, Track, Vec4 } from '../../../shared/n3ds/types'
import type { PlayOptions } from './types'

/** images de mouvement par seconde */
export const MOTION_FPS = 30
/** par os : échelle (3), quaternion (4), translation (3) */
const TRS = 10

/** décalages verticaux de la planche des yeux pendant un clignement (images de la ROM, rythme à nous) */
const BLINK = [0.25, 0.25, 0.5, 0.5, 0.5, 0.25]

export type MovingColors = Motion & { colors?: { material: string; color: number; channels: (Track | null)[] }[] }

interface Playing {
  motion: MovingColors | null
  tracks: (BoneTrack | undefined)[]
  frame: number
  loop: boolean
  speed: number
}

export class Animator {
  private current: Playing
  private previous: Playing | null = null
  private fade = 0
  private fadeLength = 0
  private queued: number | null = null
  private clock = 0
  private nextBlink: number
  private poseA: Float32Array
  private poseB: Float32Array
  /** matrices monde posées (12 nombres par os) */
  readonly world: Float32Array
  /** matrices de peau : monde posé x inverse du repos */
  readonly skin: Float32Array
  private inverse: Float32Array
  /** numéro du mouvement en cours, -1 = pose de repos */
  slot = -1
  /** décalage imposé aux yeux et à la bouche (0 à 3), null : celui du mouvement */
  face: { eyes: number | null; mouth: number | null } = { eyes: null, mouth: null }
  /** mouvements de matières en plus (ciel des décors) ; `fixed` : image figée, sinon ils bouclent */
  overlays: { motion: MovingColors; fixed: number | null }[] = []
  blink = true
  /** appelé quand un mouvement joué une fois arrive à sa fin */
  onEnd: ((slot: number) => void) | null = null

  constructor(
    private model: Model,
    private motions: (Motion | null)[],
    private random: () => number = Math.random
  ) {
    const n = model.bones.length
    this.poseA = new Float32Array(n * TRS)
    this.poseB = new Float32Array(n * TRS)
    this.world = new Float32Array(n * 12)
    this.skin = new Float32Array(n * 12)
    this.inverse = new Float32Array(n * 12)
    this.current = this.playing(null, {})
    this.pose()
    for (let i = 0; i < n; i++) invert(this.inverse, i * 12, this.world, i * 12)
    this.pose()
    this.nextBlink = 1 + random() * 3
  }

  private playing(motion: Motion | null, options: PlayOptions): Playing {
    const byName = new Map(motion?.bones.map((t) => [t.bone, t]))
    return { motion, tracks: this.model.bones.map((b) => byName.get(b.name)), frame: 0, loop: options.loop ?? motion?.loop ?? true, speed: options.speed ?? 1 }
  }

  has(slot: number): boolean {
    return !!this.motions[slot]?.bones.length
  }

  /** faux si l'emplacement est vide (le mouvement en cours continue) */
  play(slot: number, options: PlayOptions = {}): boolean {
    const motion = this.motions[slot]
    if (!motion) return false
    const fade = options.fade ?? 0.25
    this.previous = fade > 0 && this.slot >= 0 ? this.current : null
    this.fade = 0
    this.fadeLength = fade
    this.current = this.playing(motion, options)
    this.queued = options.then ?? null
    this.slot = slot
    this.pose()
    return true
  }

  get frame(): number {
    return this.current.frame
  }

  /** place le mouvement en cours à une image donnée, sans fondu (vignettes, essais) */
  seek(frame: number): void {
    this.previous = null
    this.current.frame = frame
    this.pose()
  }

  private advance(p: Playing, seconds: number): boolean {
    const length = p.motion?.frames ?? 0
    if (!length) return false
    const next = p.frame + seconds * MOTION_FPS * p.speed
    if (p.loop) p.frame = next % length
    else {
      const ended = p.frame < length && next >= length
      p.frame = Math.min(next, length)
      return ended
    }
    return false
  }

  update(seconds: number): void {
    this.clock += seconds
    const ended = this.advance(this.current, seconds)
    if (this.previous) {
      this.advance(this.previous, seconds)
      this.fade += seconds
      if (this.fade >= this.fadeLength) this.previous = null
    }
    if (this.clock > this.nextBlink + 0.3) this.nextBlink = this.clock + 2.5 + this.random() * 3
    if (ended) {
      const slot = this.slot
      if (this.queued !== null) this.play(this.queued)
      this.onEnd?.(slot)
    }
    this.pose()
  }

  private sample(p: Playing, out: Float32Array): void {
    const bones = this.model.bones
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i]
      const track = p.tracks[i]
      const c = track?.channels
      const value = (k: number, rest: number): number => (c && c[k] !== null ? sampleTrack(c[k]!, p.frame) : rest)
      let q: Vec4
      if (c && (c[3] !== null || c[4] !== null || c[5] !== null))
        q = track.axisAngle
          ? fromAxisHalfAngle([value(3, 0), value(4, 0), value(5, 0)])
          : fromEuler([value(3, bone.rotation[0]), value(4, bone.rotation[1]), value(5, bone.rotation[2])])
      else q = fromEuler(bone.rotation)
      const at = i * TRS
      for (let k = 0; k < 3; k++) {
        out[at + k] = value(k, bone.scale[k])
        out[at + 7 + k] = value(6 + k, bone.translation[k])
      }
      out[at + 3] = q[0]
      out[at + 4] = q[1]
      out[at + 5] = q[2]
      out[at + 6] = q[3]
    }
  }

  /** part du mouvement en cours dans le fondu, 0 à 1 */
  get weight(): number {
    if (!this.previous) return 1
    const t = Math.min(1, this.fade / this.fadeLength)
    return t * t * (3 - 2 * t)
  }

  private pose(): void {
    const a = this.poseA
    this.sample(this.current, a)
    const w = this.weight
    if (this.previous && w < 1) {
      this.sample(this.previous, this.poseB)
      blendPoses(a, this.poseB, w)
    }
    const bones = this.model.bones
    const local = new Float32Array(12)
    const done = new Uint8Array(bones.length)
    const build = (i: number): void => {
      if (done[i]) return
      const at = i * TRS
      compose(local, 0, [a[at], a[at + 1], a[at + 2]], [a[at + 3], a[at + 4], a[at + 5], a[at + 6]], [a[at + 7], a[at + 8], a[at + 9]])
      const parent = bones[i].parent
      if (parent < 0) this.world.set(local, i * 12)
      else {
        const own = local.slice()
        build(parent)
        multiply(this.world, i * 12, this.world, parent * 12, own, 0)
      }
      done[i] = 1
    }
    for (let i = 0; i < bones.length; i++) build(i)
    for (let i = 0; i < bones.length; i++) multiply(this.skin, i * 12, this.world, i * 12, this.inverse, i * 12)
  }

  private blinkOffset(): number {
    const k = Math.floor((this.clock - this.nextBlink) * MOTION_FPS)
    return k >= 0 && k < BLINK.length ? BLINK[k] : 0
  }

  /**
   * Coordonnées de texture d'une matière : remplit out (échelle x, y, rotation, translation x, y)
   * à partir des valeurs de la matière et de la piste du mouvement.
   */
  textureTransform(material: string, unit: number, rest: readonly number[], out: Float32Array): void {
    for (let k = 0; k < 5; k++) out[k] = rest[k]
    let animated = false
    for (const { motion, frame } of this.layers()) {
      const track = motion.materials.find((m) => m.material === material && m.unit === unit)
      track?.channels.forEach((c, k) => {
        if (c === null) return
        out[k] = sampleTrack(c, frame)
        if (k === 4) animated = typeof c !== 'number'
      })
    }
    const eye = /eye|iris/i.test(material)
    const forced = eye ? this.face.eyes : /mouth/i.test(material) ? this.face.mouth : null
    if (forced !== null) out[4] = forced * 0.25
    else if (this.blink && eye && !animated && out[4] === 0 && this.current.loop) out[4] = this.blinkOffset()
  }

  private layers(): { motion: MovingColors; frame: number }[] {
    const list = this.overlays.map((o) => ({ motion: o.motion, frame: o.fixed ?? (this.clock * MOTION_FPS) % (o.motion.frames || 1) }))
    if (this.current.motion) list.unshift({ motion: this.current.motion, frame: this.current.frame })
    return list
  }

  /** couleurs constantes animées d'une matière (décors), écrites par-dessus celles données (24 nombres) */
  colors(material: string, out: Float32Array): void {
    for (const { motion, frame } of this.layers())
      for (const t of motion.colors ?? [])
        if (t.material === material) t.channels.forEach((c, k) => c !== null && (out[t.color * 4 + k] = sampleTrack(c, frame)))
  }

  /** pièces masquées par le mouvement à l'image en cours */
  hidden(mesh: string): boolean {
    const v = this.current.motion?.visibility.find((x) => x.mesh === mesh)
    return !!v && !v.visible[Math.min(v.visible.length - 1, Math.floor(this.current.frame))]
  }
}

/** mélange deux poses (échelle et translation linéaires, quaternions par le plus court chemin) ; résultat dans a */
export function blendPoses(a: Float32Array, b: Float32Array, weightA: number): void {
  const w = weightA
  for (let at = 0; at < a.length; at += TRS) {
    for (const k of [0, 1, 2, 7, 8, 9]) a[at + k] = a[at + k] * w + b[at + k] * (1 - w)
    let dot = 0
    for (let k = 3; k < 7; k++) dot += a[at + k] * b[at + k]
    const sign = dot < 0 ? -1 : 1
    let length = 0
    for (let k = 3; k < 7; k++) {
      a[at + k] = a[at + k] * w + b[at + k] * sign * (1 - w)
      length += a[at + k] * a[at + k]
    }
    length = Math.sqrt(length) || 1
    for (let k = 3; k < 7; k++) a[at + k] /= length
  }
}
