// Moteur de particules des combats DS : émetteurs, vie des particules, animations et forces (logique pure).
// Mêmes règles et mêmes calculs en virgule fixe que le moteur du jeu ; une image = un appel à update().
import { emitChildren, emitParticles } from './emit'
import { cosIdx, mul, ONE, s16, sinIdx, SplRandom, type V3 } from './fx'
import type { Behavior, Spa, SpaResource } from './spa'

export interface Particle {
  pos: V3 // relative à l'émetteur, qui était en emitterPos à la naissance
  vel: V3
  emitterPos: V3
  rotation: number
  angularVel: number
  lifeTime: number
  age: number
  loopFactor: number
  lifeFactor: number
  lifeRateOffset: number
  texture: number
  baseAlpha: number // 0-31
  animAlpha: number // 0-31
  baseScale: number
  animScale: number
  color: number // RGB555
}

export interface Emitter {
  res: SpaResource
  resId: number
  particles: Particle[] // la plus récente en premier
  children: Particle[]
  pos: V3
  vel: V3 // ajoutée au déplacement de chaque particule
  particleInitVel: V3
  age: number
  emissionFrac: number
  axis: V3
  initAngle: number
  emissionCount: number
  radius: number
  length: number
  initVelPos: number
  initVelAxis: number
  baseScale: number
  particleLifeTime: number
  color: number // teinte de l'émetteur, RGB555
  collisionY: number | null // remplace la hauteur du plan de collision
  emissionInterval: number
  baseAlpha: number
  cross1: V3
  cross2: V3
  started: boolean
  terminate: boolean // à supprimer dès que ses particules ont disparu
  stopEmission: boolean
  paused: boolean
  hidden: boolean
  onUpdate?: (e: Emitter, back: boolean) => void // appelé avant (false) et après (true) chaque image, comme le jeu
}

const blank = (): Particle => ({
  pos: [0, 0, 0], vel: [0, 0, 0], emitterPos: [0, 0, 0], rotation: 0, angularVel: 0, lifeTime: 1, age: 0, loopFactor: 0,
  lifeFactor: 0, lifeRateOffset: 0, texture: 0, baseAlpha: 31, animAlpha: 31, baseScale: ONE, animScale: ONE, color: 0x7fff
})

const rgb = (r: number, g: number, b: number): number => (r & 31) | ((g & 31) << 5) | ((b & 31) << 10)

export class ParticleSystem {
  emitters: Emitter[] = [] // le plus récent en premier, comme le jeu
  private free: number
  readonly rnd: SplRandom

  constructor(readonly spa: Spa, seed = 0, maxParticles = 1000) {
    this.free = maxParticles
    this.rnd = new SplRandom(seed)
  }

  get count(): number {
    return this.emitters.reduce((n, e) => n + e.particles.length + e.children.length, 0)
  }

  /** Nouvel émetteur de la ressource resId en pos (+ sa position de base) ; init peut le régler avant qu'il démarre. */
  createEmitter(resId: number, pos: V3, init?: (e: Emitter) => void): Emitter {
    const r = this.spa.resources[resId]
    if (!r) throw new Error(`particules : ressource ${resId} absente`)
    const e: Emitter = {
      res: r, resId, particles: [], children: [],
      pos: [pos[0] + r.basePos[0], pos[1] + r.basePos[1], pos[2] + r.basePos[2]], vel: [0, 0, 0], particleInitVel: [0, 0, 0],
      age: 0, emissionFrac: 0, axis: [...r.axis], initAngle: r.initAngle, emissionCount: r.emissionCount, radius: r.radius,
      length: r.length, initVelPos: r.initVelPositionAmplifier, initVelAxis: r.initVelAxisAmplifier, baseScale: r.baseScale,
      particleLifeTime: r.particleLifeTime, color: 0x7fff, collisionY: null, emissionInterval: r.emissionInterval,
      baseAlpha: r.baseAlpha, cross1: [ONE, 0, 0], cross2: [0, ONE, 0], started: false, terminate: false, stopEmission: false,
      paused: false, hidden: false
    }
    init?.(e)
    this.emitters.unshift(e)
    return e
  }

  deleteEmitter(e: Emitter): void {
    const i = this.emitters.indexOf(e)
    if (i < 0) return
    this.free += e.particles.length + e.children.length
    this.emitters.splice(i, 1)
  }

  update(): void {
    for (const e of [...this.emitters]) {
      const r = e.res
      if (!e.started && e.age >= r.startDelay) {
        e.started = true
        e.age = 0
      }
      if (!e.paused) this.updateEmitter(e)
      const done = (r.autoTerminate && r.emitterLifeTime !== 0 && e.started && e.age > r.emitterLifeTime) || e.terminate
      if (done && !e.particles.length && !e.children.length) this.emitters.splice(this.emitters.indexOf(e), 1)
    }
  }

  private take = (): Particle | null => {
    if (this.free <= 0) return null
    this.free--
    return blank()
  }

  private updateEmitter(e: Emitter): void {
    const r = e.res
    const air = r.airResistance + 384
    const rnd = this.rnd
    e.onUpdate?.(e, false)
    if ((r.emitterLifeTime === 0 || e.age < r.emitterLifeTime) && e.emissionInterval && e.age % e.emissionInterval === 0 && !e.terminate && !e.stopEmission && e.started)
      emitParticles(e, rnd, this.take)
    const anims: [(p: Particle, rate: number) => void, boolean][] = []
    if (r.scaleAnim) anims.push([(p, t) => scaleAnim(p, r, t), r.scaleAnim.loop])
    if (r.colorAnim && !r.colorAnim.randomStart) anims.push([(p, t) => colorAnim(p, r, t), r.colorAnim.loop])
    if (r.alphaAnim) anims.push([(p, t) => alphaAnim(p, r, t, rnd), r.alphaAnim.loop])
    if (r.texAnim && !r.texAnim.randomStart) anims.push([(p, t) => texAnim(p, r, t), r.texAnim.loop])
    const c = r.child
    for (const p of [...e.particles]) {
      const life = ((p.lifeFactor * p.age) >> 8) & 255
      const loop = (p.lifeRateOffset + ((p.loopFactor * p.age) >> 8)) & 255
      for (const [f, isLoop] of anims) f(p, isLoop ? loop : life)
      if (r.followEmitter) p.emitterPos = [...e.pos]
      this.move(p, e, r.behaviors, air)
      if (c && c.emissionInterval) {
        const since = (p.age << 12) - (mul(p.lifeTime << 12, c.emissionDelay << 12) >> 8)
        if (since >= 0 && (since >> 12) % c.emissionInterval === 0) emitChildren(p, e, rnd, this.take)
      }
      if (++p.age > p.lifeTime) this.drop(e.particles, p)
    }
    if (c) {
      for (const p of [...e.children]) {
        const t = p.lifeTime ? Math.trunc((p.age << 8) / p.lifeTime) : 255
        if (c.hasScaleAnim) p.animScale = s16(c.endScale + Math.trunc(((c.endScale - ONE) * (t - 255)) / 255))
        if (c.hasAlphaAnim) p.animAlpha = Math.trunc(((255 - t) * 31) / 255) & 31
        if (c.followEmitter) p.emitterPos = [...e.pos]
        this.move(p, e, c.hasBehaviors ? r.behaviors : [], air)
        if (++p.age > p.lifeTime) this.drop(e.children, p)
      }
    }
    e.age++
    e.onUpdate?.(e, true)
  }

  private drop(list: Particle[], p: Particle): void {
    list.splice(list.indexOf(p), 1)
    this.free++
  }

  private move(p: Particle, e: Emitter, behaviors: Behavior[], air: number): void {
    const acc: V3 = [0, 0, 0]
    for (const b of behaviors) behave(b, p, acc, e, this.rnd)
    p.rotation = (p.rotation + p.angularVel) & 0xffff
    for (let k = 0; k < 3; k++) {
      p.vel[k] = (Math.imul(p.vel[k], air) >> 9) + acc[k]
      p.pos[k] = (p.pos[k] + p.vel[k] + e.vel[k]) | 0
    }
  }
}

function scaleAnim(p: Particle, r: SpaResource, t: number): void {
  const a = r.scaleAnim!
  if (t < a.in) p.animScale = s16(a.start + Math.trunc(((a.mid - a.start) * t) / a.in))
  else if (t < a.out) p.animScale = a.mid
  else p.animScale = s16(a.end + Math.trunc(((a.end - a.mid) * (t - 255)) / (255 - a.out)))
}

function colorAnim(p: Particle, r: SpaResource, t: number): void {
  const a = r.colorAnim!
  const mix = (from: number, to: number, k: number, n: number): number => {
    if (!a.interpolate) return to
    const ch = (s: number): number => {
      const f = (from >> s) & 31
      return f + Math.trunc((k * (((to >> s) & 31) - f)) / n)
    }
    return rgb(ch(0), ch(5), ch(10))
  }
  if (t < a.in) p.color = a.start
  else if (t < a.peak) p.color = mix(a.start, r.color, t - a.in, a.peak - a.in)
  else if (t < a.out) p.color = mix(r.color, a.end, t - a.peak, a.out - a.peak)
  else p.color = a.end
}

function alphaAnim(p: Particle, r: SpaResource, t: number, rnd: SplRandom): void {
  const a = r.alphaAnim!
  let v: number
  if (t < a.in) v = a.start + Math.trunc(((a.mid - a.start) * t) / a.in)
  else if (t < a.out) v = a.mid
  else v = a.end + Math.trunc(((a.end - a.mid) * (t - 255)) / (255 - a.out))
  p.animAlpha = ((v * (255 - ((a.randomRange * (rnd.next() >>> 24)) >> 8))) >> 8) & 31
}

function texAnim(p: Particle, r: SpaResource, t: number): void {
  const a = r.texAnim!
  for (let i = 0; i < a.textures.length; i++) {
    if (t < a.step * (i + 1)) {
      p.texture = a.textures[i]
      return
    }
  }
}

function behave(b: Behavior, p: Particle, acc: V3, e: Emitter, rnd: SplRandom): void {
  switch (b.kind) {
    case 'gravity':
      acc[0] += b.x
      acc[1] += b.y
      acc[2] += b.z
      return
    case 'random':
      if (b.interval && p.age % b.interval) return
      acc[0] += rnd.range(b.x)
      acc[1] += rnd.range(b.y)
      acc[2] += rnd.range(b.z)
      return
    case 'magnet': {
      const t: V3 = [b.x, b.y, b.z]
      for (let k = 0; k < 3; k++) acc[k] += Math.imul(b.force, t[k] - p.pos[k] - p.vel[k]) >> 12
      return
    }
    case 'spin': {
      const s = sinIdx(b.angle)
      const c = cosIdx(b.angle)
      const [x, y, z] = p.pos
      if (b.axis === 0) p.pos = [x, mul(y, c) - mul(z, s), mul(y, s) + mul(z, c)]
      else if (b.axis === 1) p.pos = [mul(x, c) + mul(z, s), y, -mul(x, s) + mul(z, c)]
      else p.pos = [mul(x, c) - mul(y, s), mul(x, s) + mul(y, c), z]
      return
    }
    case 'collision': {
      const y = e.collisionY ?? b.y
      const ey = p.emitterPos[1]
      if ((ey < y && ey + p.pos[1] > y) || (ey >= y && ey + p.pos[1] < y)) {
        p.pos[1] = y - ey
        if (b.bounce) p.vel[1] = -mul(p.vel[1], b.elasticity)
        else p.age = p.lifeTime
      }
      return
    }
    case 'convergence': {
      const t: V3 = [b.x, b.y, b.z]
      for (let k = 0; k < 3; k++) p.pos[k] += mul(b.force, t[k] - p.pos[k])
      return
    }
  }
}
