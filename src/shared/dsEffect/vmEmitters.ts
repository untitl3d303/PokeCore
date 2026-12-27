// Particules pilotées par la machine d'effets DS : fichiers chargés (16 places), émetteurs posés entre
// attaquant et défenseur, trajets en arc ou en cercle, caméra « écran » 8 x 6 pour les variantes Ortho.
// Logique pure, virgule fixe 1 = 4096 (positions du terrain).
import { cosIdx, sinIdx } from './fx'
import { ParticleSystem, type Emitter } from './particles'
import { parseSpa } from './spa'
import { defaultPos, defenderForEmitter, defenderPositions, targetPosition, CODE, NONE, TARGET, type Scene } from './vmPlace'
import { fxDiv, fxMul, type V3 } from './vmTween'

export const EMIT = { explicit: 8, attacker: 9, attackerMirror: 10, defender: 11, defenderMirror: 12, screenAttacker: 13 } as const
export const OFFSET = { world: 0, projectMirror: 1, project: 2, projectStart: 3 } as const
const MOTION = { still: 0, flat: 1, arc: 2, arcDelayed: 3, flatFromTarget: 4, waveY: 5, waveZ: 6 } as const
const TAILWIND = 366
const BALL = { none: 0, poke: 4, cherish: 16, dream: 25 }

export interface EmitParam {
  from: number
  to: number
  fromPos: V3
  toPos: V3
  offset: V3
  radiusScale: number
  lifeScale: number
  scaleScale: number
  cameraScale: number
  offsetMode: number
  motion: number
  motionFrames: number // virgule fixe (N images = N * 4096)
  motionHeight: number
  turns: number
  flip: boolean
}

export const emitParam = (p: Partial<EmitParam>): EmitParam => ({
  from: 0, to: 0, fromPos: [0, 0, 0], toPos: [0, 0, 0], offset: [0, 0, 0], radiusScale: 0, lifeScale: 0, scaleScale: 0,
  cameraScale: 0, offsetMode: OFFSET.world, motion: MOTION.still, motionFrames: 0, motionHeight: 0, turns: 1, flip: false, ...p
})

export interface ParticleSlot {
  id: number
  sys: ParticleSystem
  ortho: boolean // dessinée avec la caméra « écran » (x -4..4, y -3..3)
}

/** Caméra vue par la machine : œil et cible du terrain. */
export interface CamView { eye: V3; target: V3 }

// Projection de la caméra de combat DS (demi-angle 13 degrés, largeur / hauteur 1,35, proche 1, loin 512).
const COT = 0xf97 / 0x399
const ASPECT = 0x159a / 4096
const NEAR = 1
const FAR = 512

/** ProjectToScreen : point du terrain -> repère de la caméra « écran » (x -4..4, y -3..3, z = -profondeur). */
export function projectToScreen(p: V3, cam: CamView, offset?: V3): V3 {
  const q = offset ? [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]] : p
  const e = cam.eye.map((v) => v / 4096)
  const t = cam.target.map((v) => v / 4096)
  const f = unitF([t[0] - e[0], t[1] - e[1], t[2] - e[2]])
  const r = unitF(crossF(f, [0, 1, 0]))
  const u = crossF(r, f)
  const d = [q[0] / 4096 - e[0], q[1] / 4096 - e[1], q[2] / 4096 - e[2]]
  const vz = dotF(d, f) // = w
  const x = ((COT / ASPECT) * dotF(d, r)) / vz
  const y = (COT * dotF(d, u)) / vz
  const zc = ((FAR + NEAR) / (FAR - NEAR)) * vz - (2 * FAR * NEAR) / (FAR - NEAR)
  return [Math.round(x * 4 * 4096), Math.round(y * 3 * 4096), Math.round(-zc * 4096)]
}

type F3 = number[]
const dotF = (a: F3, b: F3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const crossF = (a: F3, b: F3): F3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unitF = (v: F3): F3 => {
  const l = Math.hypot(v[0], v[1], v[2])
  return l ? v.map((c) => c / l) : [0, 0, 0]
}
const acosIdx = (c: number): number => Math.round((Math.acos(Math.max(-1, Math.min(1, c / 4096))) * 0x8000) / Math.PI)

// Rotation qui amène le vecteur unitaire a sur b (axe a x b) : renvoie la fonction qui l'applique.
function rotation(a: F3, b: F3): (v: F3) => F3 {
  const c = dotF(a, b)
  let k = crossF(a, b)
  const s = Math.hypot(k[0], k[1], k[2])
  if (s < 1e-9) {
    if (c > 0) return (v) => v
    k = [0, 1, 0] // demi-tour autour de y
  } else k = k.map((x) => x / s)
  const th = Math.atan2(s, c)
  const cs = Math.cos(th)
  const sn = Math.sin(th)
  return (v) => {
    const kv = crossF(k, v)
    const kd = dotF(k, v) * (1 - cs)
    return [0, 1, 2].map((i) => v[i] * cs + kv[i] * sn + k[i] * kd)
  }
}

interface ArcWork {
  frames: number
  angle: number
  angle2: number
  angleStep: number
  angle2Step: number
  wait: number
  waitAccum: number
  waitStep: number
  radius: number
  height: number
  type: number
  offsetMode: number
  map: (v: F3) => F3 // repère du trajet : +x de from vers to
  origin: V3
}

export class VmParticles {
  readonly slots: (ParticleSlot | null)[] = new Array(16).fill(null)
  private seed = 1

  constructor(
    private readonly load: (file: number) => Uint8Array | null,
    private readonly cam: () => CamView
  ) {}

  /** Numéro de fichier selon la balle (fichiers 3, 29, 46-49 : une version par balle). */
  static ballFile(id: number, ball: number): number {
    if (ball === BALL.none || ball > BALL.dream) ball = BALL.poke
    let b = ball - 1
    if (id === 3) return id + b
    if (id === 29) {
      if (b + 1 === BALL.dream) b = 16
      else if (b + 1 >= BALL.cherish) b = 3
      return id + b
    }
    if (id >= 46 && id <= 49) return id + b * 4
    return id
  }

  find(id: number): number {
    return this.slots.findIndex((s) => s?.id === id)
  }

  /** Charge un fichier s'il ne l'est pas ; vrai si un nouveau chargement a eu lieu. */
  loadFile(id: number): boolean {
    if (this.find(id) >= 0) return false
    const i = this.slots.indexOf(null)
    if (i < 0) return false
    const b = this.load(id)
    if (!b) return false
    this.slots[i] = { id, sys: new ParticleSystem(parseSpa(b), this.seed++), ortho: false }
    return true
  }

  remove(id: number): void {
    const i = this.find(id)
    if (i >= 0) this.slots[i] = null
  }

  clear(): void {
    this.slots.fill(null)
  }

  get busy(): boolean {
    return this.slots.some((s) => s && s.sys.emitters.length > 0)
  }

  update(): void {
    for (const s of this.slots) s?.sys.update()
  }

  /** AddEmitters : un émetteur par défenseur, ou par place de son camp, ou un seul. */
  add(s: Scene, hidden: (pos: number) => boolean, slot: number, resId: number, p: EmitParam): void {
    const sl = this.slots[slot]
    if (!sl || !sl.sys.spa.resources[resId]) return
    if (p.to === p.from && (p.to === EMIT.defender || p.to === EMIT.defenderMirror)) {
      if (p.to === EMIT.defenderMirror) p.flip = true
      for (const pos of defenderPositions(s, hidden)) this.create(s, sl, resId, { ...p, from: pos, to: pos })
    } else if (p.to === p.from && s.moveTarget === TARGET.userSide && !s.isEffect && s.move !== TAILWIND && (p.to === EMIT.attacker || p.to === EMIT.attackerMirror)) {
      if (p.to === EMIT.attackerMirror) p.flip = true
      const pos = s.style === 0 ? s.attacker : s.attacker & 1 ? 1 : 0
      this.create(s, sl, resId, { ...p, from: pos, to: pos })
    } else this.create(s, sl, resId, { ...p })
  }

  /** Ortho : la place est dessinée avec la caméra « écran » à partir de maintenant. */
  setOrtho(slot: number): void {
    const sl = this.slots[slot]
    if (sl) sl.ortho = true
  }

  /** Un seul émetteur, sans répartition (EmitterAddAt, EmitterMove...). */
  addOne(s: Scene, slot: number, resId: number, p: EmitParam): void {
    const sl = this.slots[slot]
    if (sl && sl.sys.spa.resources[resId]) this.create(s, sl, resId, p)
  }

  private create(s: Scene, sl: ParticleSlot, resId: number, p: EmitParam): void {
    sl.sys.createEmitter(resId, [0, 0, 0], (e) => this.init(s, e, p))
  }

  // InitEmitter du jeu.
  private init(s: Scene, e: Emitter, p: EmitParam): void {
    let flip = p.flip
    let from: V3 = [0, 0, 0]
    let to: V3 = [0, 0, 0]
    const doubleAt = (code: number, base: number): V3 => defaultPos(code - base, s.style) // 14-17 et 18-21 -> places 2-5 du double
    const zOff = (code: number): number => [0x1a00, 0x2600, 0x600, 0x3900][code - 18] ?? 0
    let fc = p.from
    if (fc === EMIT.attacker || fc === EMIT.defender) fc = targetPosition(s, fc + 5)
    else if (fc === EMIT.explicit) from = [...p.fromPos]
    else if (fc >= 14 && fc <= 17) (from = doubleAt(fc, 12), (fc = -1))
    else if (fc >= 18 && fc <= 21) (from = doubleAt(fc, 16), (from[2] += zOff(fc)), (fc = -1))
    if (fc !== -1 && fc !== EMIT.explicit) from = defaultPos(fc, s.style)
    let tc = p.to
    if (tc === EMIT.attacker) tc = targetPosition(s, CODE.attacker)
    else if (tc === EMIT.attackerMirror) (flip = true), (tc = targetPosition(s, CODE.attacker))
    else if (tc === EMIT.defender || tc === EMIT.defenderMirror) {
      if (tc === EMIT.defenderMirror) flip = true
      to = defaultPos(defenderForEmitter(s), s.style)
      tc = -1
    } else if (tc === EMIT.explicit) to = [...p.toPos]
    else if (tc >= 14 && tc <= 17) (to = doubleAt(tc, 12), (tc = -1))
    else if (tc >= 18 && tc <= 21) (to = doubleAt(tc, 16), (to[2] += zOff(fc)), (tc = -1)) // le jeu regarde « from » : bogue gardé
    if (tc !== -1 && tc !== EMIT.explicit) to = defaultPos(tc === NONE ? 1 : tc, s.style)
    from[2] += 0x500
    to[2] += 0x500
    const cam = this.cam()
    let start: V3 = from
    if (p.offsetMode === OFFSET.projectMirror || p.offsetMode === OFFSET.project) {
      from = projectToScreen(from, cam, p.offset)
      to = projectToScreen(to, cam, p.offset)
    } else if (p.offsetMode === OFFSET.projectStart) {
      start = [...from]
      from[1] += p.offset[1]
      start = projectToScreen(start, cam, p.offset)
    } else from[1] += p.offset[1]
    to[1] += p.offset[1]
    if (p.motion !== MOTION.still) this.arc(e, p, from, to)
    const r = e.res
    if (fc !== EMIT.explicit && tc !== EMIT.explicit && fc !== tc) {
      const rel: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      for (const b of r.behaviors) if (b.kind === 'magnet' || b.kind === 'convergence') (b.x = rel[0]), (b.y = rel[1]), (b.z = rel[2])
      const v = unitF([e.axis[0], 0, e.axis[2]])
      const flat = unitF([rel[0], 0, rel[2]])
      const angle = acosIdx(Math.round(dotF(v, flat) * 4096))
      const rot = rotation(v, flat)
      let a = unitF(rot([e.axis[0], e.axis[1], e.axis[2]]))
      if (flip) a = [-a[0], a[1], -a[2]]
      e.axis = a.map((c) => Math.round(c * 4096)) as V3
      const spin = angle < 0x2000 || (angle > 0x6000 && angle < 0xa000) || angle > 0xe000 ? 0 : 2
      for (const b of r.behaviors) if (b.kind === 'spin') b.axis = spin
    }
    if ((p.offsetMode !== OFFSET.world && fc & 1) || p.offsetMode === OFFSET.world || p.offsetMode === OFFSET.project || p.offsetMode === OFFSET.projectStart) {
      if (p.radiusScale) (e.radius = fxMul(e.radius, p.radiusScale)), (e.length = fxMul(e.length, p.radiusScale))
      if (p.lifeScale) e.particleLifeTime = fxMul(e.particleLifeTime << 12, p.lifeScale) >> 12
      if (p.scaleScale) e.baseScale = (fxMul(e.baseScale, p.scaleScale) << 16) >> 16
      if (p.cameraScale) {
        e.initVelPos = ((Math.floor((e.initVelPos * p.cameraScale) / 4096) << 16) >> 16)
        e.initVelAxis = ((Math.floor((e.initVelAxis * p.cameraScale) / 4096) << 16) >> 16)
      }
    }
    const at = p.offsetMode === OFFSET.projectStart ? start : from
    e.pos = [at[0] + r.basePos[0], at[1] + r.basePos[1], at[2] + r.basePos[2]]
  }

  // Trajet en arc / à plat / en vague entre from et to (MoveEmitterArc).
  private arc(e: Emitter, p: EmitParam, from: V3, to: V3): void {
    const step = (n: number): number => {
      const v = fxDiv(n * 4096, p.motionFrames)
      return v === 0 ? 1 : v
    }
    if (p.motion === MOTION.flatFromTarget) {
      const f = from
      from = [...to]
      to = [f[0] + from[0], f[1] + from[1], f[2] + from[2]]
    }
    const dir = unitF([to[0] - from[0], to[1] - from[1], to[2] - from[2]])
    const w: ArcWork = {
      frames: p.motionFrames >> 12, angle: 0, angle2: 0, angleStep: 0, angle2Step: 0, wait: 0, waitAccum: 0, waitStep: 0,
      radius: Math.trunc(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 2),
      height: p.motion === MOTION.flat || p.motion === MOTION.flatFromTarget ? 0 : p.motionHeight,
      type: p.motion, offsetMode: p.offsetMode, map: rotation([1, 0, 0], dir), origin: [...from]
    }
    if (p.motion === MOTION.arcDelayed) w.angleStep = step(0x6000)
    else if (p.motion === MOTION.waveY || p.motion === MOTION.waveZ) {
      w.angleStep = step(0x8000)
      w.angle2Step = fxMul(fxDiv(0x10000 * 4096, p.motionFrames), p.turns) // le jeu multiplie en virgule fixe par un entier
    } else w.angleStep = step(0x8000)
    e.onUpdate = (em, back) => {
      if (!back || w.frames === 0) return
      if (w.type === MOTION.arcDelayed) {
        if (w.wait !== 0) {
          w.wait--
          return
        }
        w.waitStep += 12
        w.waitAccum += w.waitStep
        w.wait = w.waitAccum >> 12
      }
      w.frames--
      w.angle += w.angleStep
      w.angle2 += w.angle2Step
      const a = ((w.angle >> 12) + 0xc000) & 0xffff
      const a2 = ((w.angle2 >> 12) + 0xc000) & 0xffff
      const x = fxMul(sinIdx(a), w.radius) + w.radius
      let y = 0
      let z = 0
      if (w.type === MOTION.waveZ) z = fxMul(cosIdx(a2), w.height)
      else if (w.type === MOTION.waveY) y = fxMul(cosIdx(a2), w.height)
      else y = fxMul(cosIdx(a), w.height)
      const m = w.map([x, y, z])
      let pos: V3 = [Math.round(m[0]) + w.origin[0], Math.round(m[1]) + w.origin[1], Math.round(m[2]) + w.origin[2]]
      if (w.offsetMode !== OFFSET.world) pos = projectToScreen(pos, this.cam())
      const b = em.res.basePos
      em.pos = [pos[0] + b[0], pos[1] + b[1], pos[2] + b[2]]
    }
  }

  /** OrbitEmitters : émetteur qui tourne autour de l'attaquant (types 0-1), du défenseur (2-3) ou du centre (4-5). */
  orbit(s: Scene, slot: number, resId: number, a: number[], ortho: boolean): void {
    const [type, rx, rz, offY, frames, waitReset, , delayReset] = a
    const sl = this.slots[slot]
    if (!sl || !sl.sys.spa.resources[resId] || !frames) return
    let pos = 0
    let center: V3 = [0, 0, 0]
    if (type <= 1) center = defaultPos((pos = targetPosition(s, CODE.attacker)), s.style)
    else if (type <= 3) center = defaultPos((pos = targetPosition(s, CODE.defender)), s.style)
    let angle = pos & 1 ? 0x8000 : 0
    center[1] += offY
    const step = Math.trunc(0x10000 / frames)
    let left = frames
    let wait = 0
    let delay = 0
    sl.sys.createEmitter(resId, [0, 0, 0], (e) => {
      if (ortho && center[2] < 0) e.baseScale = 0x800
      e.onUpdate = (em, back) => {
        if (!back) return
        if (delay !== 0) return void delay--
        if (wait !== 0) return void wait--
        wait = waitReset
        angle = (type & 1 ? angle - step : angle + step) & 0xffff
        let p: V3 = [fxMul(sinIdx(angle), rx) + center[0], center[1], fxMul(cosIdx(angle), rz) + center[2]]
        if (ortho) p = projectToScreen(p, this.cam())
        const b = em.res.basePos
        em.pos = [p[0] + b[0], p[1] + b[1], p[2] + b[2]]
        if (left !== 0) left--
        else (left = frames), (delay = delayReset)
      }
    })
  }
}

