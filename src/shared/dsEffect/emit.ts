// Naissance des particules d'un émetteur DS : position de départ, vitesse, taille, couleur, rotation, durée de vie
// (logique pure, mêmes calculs et même ordre de tirages au hasard que le moteur du jeu).
import { cosIdx, cross, mul, normalize, ONE, s16, sinIdx, type SplRandom, type V3 } from './fx'
import type { Emitter, Particle } from './particles'

const POINT = 0
const SPHERE_SURFACE = 1
const CIRCLE_BORDER = 2
const CIRCLE_BORDER_UNIFORM = 3
const SPHERE = 4
const CIRCLE = 5
const CYLINDER_SURFACE = 6
const CYLINDER = 7
const HEMISPHERE_SURFACE = 8
const HEMISPHERE = 9
const NEEDS_AXES = new Set([CIRCLE_BORDER, CIRCLE_BORDER_UNIFORM, CIRCLE, CYLINDER_SURFACE, CYLINDER, HEMISPHERE_SURFACE, HEMISPHERE])

// Deux axes perpendiculaires à l'axe d'émission (et entre eux).
function crossAxes(e: Emitter): void {
  let up: V3 = [0, ONE, 0]
  const ax = e.res.emissionAxis
  const axis: V3 = ax === 2 ? [ONE, 0, 0] : ax === 1 ? [0, ONE, 0] : ax === 0 ? [0, 0, ONE] : normalize(e.axis)
  const d = mul(up[0], axis[0]) + mul(up[1], axis[1]) + mul(up[2], axis[2])
  if (d === ONE || d === -ONE) up = [ONE, 0, 0]
  const c1 = cross(axis, up)
  const c2 = cross(axis, c1)
  e.cross1 = normalize(c1)
  e.cross2 = normalize(c2)
}

// Coordonnées dans le repère (axe croisé 1, axe croisé 2, normale) -> position.
function tilt(src: V3, e: Emitter): V3 {
  const n = normalize(cross(e.cross1, e.cross2))
  const out: V3 = [0, 0, 0]
  for (let k = 0; k < 3; k++) out[k] = mul(src[0], e.cross1[k]) + mul(src[1], e.cross2[k]) + mul(src[2], n[k])
  return out
}

export function emitParticles(e: Emitter, rnd: SplRandom, take: () => Particle | null): void {
  const r = e.res
  const emissions = e.emissionCount + e.emissionFrac
  e.emissionFrac = emissions & 0xfff
  const n = emissions >> 12
  const type = r.emissionType
  if (NEEDS_AXES.has(type)) crossAxes(e)
  let circle = 0
  for (let i = 0; i < n; i++) {
    const p = take()
    if (!p) return
    e.particles.unshift(p)
    let pos: V3 = [0, 0, 0]
    let vel: V3 = [0, 0, 0]
    const rad = e.radius
    if (type === SPHERE_SURFACE) {
      const v = rnd.vec()
      pos = [mul(v[0], rad), mul(v[1], rad), mul(v[2], rad)]
    } else if (type === CIRCLE_BORDER) {
      const v = rnd.vecXY()
      pos = tilt([mul(v[0], rad), mul(v[1], rad), 0], e)
    } else if (type === CIRCLE_BORDER_UNIFORM) {
      const a = Math.trunc((circle++ * 0x10000) / n)
      pos = tilt([mul(sinIdx(a), rad), mul(cosIdx(a), rad), 0], e)
    } else if (type === SPHERE) {
      const v = rnd.vec()
      pos = [mul(mul(v[0], rad), rnd.range(ONE)), 0, 0]
      pos[1] = mul(mul(v[1], rad), rnd.range(ONE))
      pos[2] = mul(mul(v[2], rad), rnd.range(ONE))
    } else if (type === CIRCLE) {
      const v = rnd.vecXY()
      const x = mul(mul(v[0], rad), rnd.range(ONE))
      const y = mul(mul(v[1], rad), rnd.range(ONE))
      pos = tilt([x, y, 0], e)
    } else if (type === HEMISPHERE_SURFACE || type === HEMISPHERE) {
      let v = rnd.vec()
      const nrm = cross(e.cross1, e.cross2)
      const d = nrm[0] * v[0] + nrm[1] * v[1] + nrm[2] * v[2]
      if (type === HEMISPHERE_SURFACE ? d <= 0 : d < 0) v = [-v[0], -v[1], -v[2]]
      if (type === HEMISPHERE_SURFACE) pos = [mul(v[0], rad), mul(v[1], rad), mul(v[2], rad)]
      else {
        pos = [0, 0, 0]
        for (let k = 0; k < 3; k++) pos[k] = mul(mul(v[k], rad), (rnd.range(ONE) >> 1) + ONE / 2)
      }
    } else if (type === CYLINDER_SURFACE || type === CYLINDER) {
      vel = rnd.vecXY() // direction hors de l'axe, remplacée par la vitesse plus bas
      const x = type === CYLINDER ? mul(mul(vel[0], rad), rnd.range(ONE)) : mul(vel[0], rad)
      const y = type === CYLINDER ? mul(mul(vel[1], rad), rnd.range(ONE)) : mul(vel[1], rad)
      pos = tilt([x, y, rnd.range(e.length)], e)
    } else if (type !== POINT) throw new Error(`émission inconnue ${type}`)
    p.pos = pos
    // vitesse : en s'éloignant de l'émetteur, et le long de son axe
    const vpa = rnd.vary(e.initVelPos, r.velocityVariance)
    const vaa = rnd.vary(e.initVelAxis, r.velocityVariance)
    let dir: V3
    if (type === CYLINDER_SURFACE) {
      const out: V3 = [0, 0, 0]
      for (let k = 0; k < 3; k++) out[k] = mul(vel[0], e.cross1[k]) + mul(vel[1], e.cross2[k])
      dir = normalize(out)
    } else if (!pos[0] && !pos[1] && !pos[2]) dir = rnd.vec()
    else dir = normalize(pos)
    p.vel = [0, 1, 2].map((k) => e.particleInitVel[k] + (mul(dir[k], vpa) + mul(e.axis[k], vaa))) as V3
    p.emitterPos = [...e.pos]
    p.baseScale = rnd.vary(e.baseScale, r.scaleVariance)
    p.animScale = ONE
    const ca = r.colorAnim
    if (ca?.randomStart) p.color = [ca.start, r.color, ca.end][(rnd.next() >>> 20) % 3]
    else p.color = r.color
    p.baseAlpha = e.baseAlpha & 31
    p.animAlpha = 31
    p.rotation = r.randomInitAngle ? rnd.next() & 0xffff : e.initAngle
    p.angularVel = r.hasRotation ? s16(((r.maxRotation - r.minRotation) * (rnd.next() >>> 20) + (r.minRotation << 12)) >> 12) : 0
    p.lifeTime = (((e.particleLifeTime * (255 - ((r.lifeTimeVariance * (rnd.next() >>> 24)) >> 8))) >> 8) + 1) & 0xffff
    p.age = 0
    const ta = r.texAnim
    if (ta?.randomStart) p.texture = ta.textures[(rnd.next() >>> 20) % ta.textures.length]
    else p.texture = ta ? ta.textures[0] : r.texture
    p.loopFactor = Math.trunc(0xffff / r.loopTime)
    p.lifeFactor = Math.trunc(0xffff / p.lifeTime)
    p.lifeRateOffset = r.randomLoopOffset ? rnd.next() >>> 24 : 0
  }
}

export function emitChildren(parent: Particle, e: Emitter, rnd: SplRandom, take: () => Particle | null): void {
  const c = e.res.child!
  const ratio = mul(c.velocityRatio << 12, ONE / 256)
  for (let i = 0; i < c.emissionCount; i++) {
    const p = take()
    if (!p) return
    e.children.unshift(p)
    p.pos = [...parent.pos]
    p.vel = [0, 0, 0]
    for (let k = 0; k < 3; k++) p.vel[k] = mul(parent.vel[k], ratio) + rnd.range(c.randomInitVelMag)
    p.emitterPos = [...parent.emitterPos]
    const scale = Math.imul(parent.baseScale, parent.animScale) >> 12
    p.baseScale = Math.imul(scale, c.scaleRatio + 1) >> 6
    p.animScale = ONE
    p.color = c.useChildColor ? c.color : parent.color
    p.baseAlpha = ((parent.baseAlpha * (parent.animAlpha + 1)) >> 5) & 31
    p.animAlpha = 31
    p.rotation = c.rotationType === 0 ? 0 : parent.rotation
    p.angularVel = c.rotationType === 2 ? parent.angularVel : 0
    p.lifeTime = c.lifeTime
    p.age = 0
    p.texture = c.texture
    const half = parent.lifeTime >> 1
    p.loopFactor = half ? Math.trunc(0xffff / half) : 0
    p.lifeFactor = Math.trunc(0xffff / parent.lifeTime)
    p.lifeRateOffset = 0
  }
}
