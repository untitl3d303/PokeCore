// Simulation des particules d'un émetteur, pas à pas, à 30 images par seconde. Hasard à graine : même effet, même
// dessin. L'interprétation du volume d'émission et des parts aléatoires est supposée.
import { turn } from './effectAnchors'
import type { DrawnParticle, Emitter } from './effectTypes'
import type { Vec3, Vec4 } from './types'

export interface Particle {
  emitter: Emitter
  resource: number
  age: number
  life: number
  position: Vec3
  velocity: Vec3
  gravity: Vec3
  rotation: number
  spin: number
  scale: [number, number]
  /** direction d'émission, dans le monde */
  aim: Vec3
  lift?: number
}

export type Random = () => number

export function seeded(seed: number): Random {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 0x100000000
  }
}

/** place d'un objet : position, échelle, et angle autour de la verticale */
export interface Placement {
  position: Vec3
  scale: Vec3
  yaw: number
  lift?: number
}

function inShape(e: Emitter, random: Random): Vec3 {
  if (e.shape === 0) return [0, 0, 0]
  const angle = random() * Math.PI * 2
  // formes 1 à 3 : cercle à plat ; au-delà : volume arrondi
  if (e.shape < 4) return [Math.cos(angle) * e.radius[0], 0, Math.sin(angle) * e.radius[2]]
  const y = random() * 2 - 1
  const k = Math.sqrt(1 - y * y) * Math.cbrt(random())
  return [Math.cos(angle) * k * e.radius[0], y * e.radius[1], Math.sin(angle) * k * e.radius[2]]
}

/** particules que l'émetteur lance à cet âge (en images depuis la création) */
export function emit(e: Emitter, resource: number, age: number, at: Placement, random: Random, into: Particle[]): void {
  const t = age - e.start
  if (t < 0 || t >= e.duration || t % e.interval !== 0) return
  const count = Math.floor(e.rate) + (random() < e.rate % 1 ? 1 : 0)
  const size = (Math.abs(at.scale[0]) + Math.abs(at.scale[1]) + Math.abs(at.scale[2])) / 3
  const world = (v: Vec3): Vec3 => turn([v[0] * at.scale[0], v[1] * at.scale[1], v[2] * at.scale[2]], at.yaw)
  for (let n = 0; n < Math.min(count, 64) && into.length < 4000; n++) {
    const inside = inShape(e, random)
    const local = world([e.offset[0] + inside[0], e.offset[1] + inside[1], e.offset[2] + inside[2]])
    const angle = random() * Math.PI * 2
    const y = random() * 2 - 1
    const flat = Math.sqrt(1 - y * y)
    const slow = 1 - random() * Math.min(1, Math.max(0, e.speedRandom))
    const direction = world(e.direction)
    const around: Vec3 = [Math.cos(angle) * flat, y, Math.sin(angle) * flat]
    into.push({
      emitter: e,
      resource,
      age: 0,
      life: Math.max(1, e.life - Math.floor(random() * e.lifeRandom)),
      position: [at.position[0] + local[0], at.position[1] + local[1], at.position[2] + local[2]],
      velocity: [0, 1, 2].map((k) => (around[k] * e.speed * size + direction[k] * e.directionSpeed) * slow) as Vec3,
      gravity: world(e.gravity),
      rotation: e.rotation + random() * e.rotationRandom,
      spin: e.spin + random() * e.spinRandom,
      scale: [size, size],
      aim: direction,
      lift: at.lift
    })
  }
}

/** avance d'une image ; rend faux quand la particule est morte */
export function advance(p: Particle): boolean {
  p.age++
  if (p.age >= p.life) return false
  const drag = p.emitter.drag
  for (let k = 0; k < 3; k++) {
    p.velocity[k] = p.velocity[k] * drag + p.gravity[k]
    p.position[k] += p.velocity[k]
  }
  p.rotation += p.spin
  return true
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t))

/** valeur à trois temps : départ, montée jusqu'à t1, palier, variation finale de t2 à 1 */
function envelope(start: number, rise: number, end: number, t1: number, t2: number, t: number): number {
  const top = t1 > 0 ? start + rise : start
  if (t1 > 0 && t < t1) return mix(start, top, t / t1)
  if (t2 > 0 && t2 < 1 && t > t2) return mix(top, top + end, (t - t2) / (1 - t2))
  return top
}

function colorAt(keys: [Vec4, Vec4, Vec4], times: Vec3, t: number): Vec4 {
  const [a, b, c] = keys
  if (times[1] <= 0 || t <= times[0]) return [...a] as Vec4
  if (t < times[1]) return a.map((v, k) => mix(v, b[k], (t - times[0]) / (times[1] - times[0] || 1))) as Vec4
  if (times[2] <= times[1] || t <= times[2]) return [...b] as Vec4
  return b.map((v, k) => mix(v, c[k], (t - times[2]) / (1 - times[2] || 1))) as Vec4
}

/** les lentes suivent la direction de l'émetteur, les rapides leur vitesse */
function axisOf(p: Particle): Vec3 | null {
  const fast = Math.hypot(...p.velocity) > 0.5 && p.emitter.speed + Math.abs(p.emitter.directionSpeed) > 0.5
  const v = fast ? p.velocity : p.aim
  const n = Math.hypot(...v)
  return n > 1e-4 ? [v[0] / n, v[1] / n, v[2] / n] : null
}

export function draw(p: Particle): DrawnParticle {
  const e = p.emitter
  const t = p.age / p.life
  const color = colorAt(e.colors, e.colorTimes, t)
  color[3] = Math.min(1, Math.max(0, envelope(e.alpha[0], e.alpha[1], e.alpha[2], e.alphaTimes[0], e.alphaTimes[1], t)))
  const size = [0, 1].map((k) => Math.max(0, e.size[k] * envelope(e.scaleStart[k], e.scaleRise[k], e.scaleEnd[k], e.scaleTimes[0], e.scaleTimes[1], t)) * p.scale[k]) as [number, number]
  const cell = e.frames.length ? e.frames[Math.min(e.frames.length - 1, Math.floor(t * e.frames.length))] : 0
  const uv: Vec4 = [(cell % e.columns) / e.columns, 1 - (Math.floor(cell / e.columns) + e.repeat[1]) / e.rows, e.repeat[0] / e.columns, e.repeat[1] / e.rows]
  return {
    resource: p.resource,
    texture: e.texture,
    blend: e.blend,
    position: [...p.position] as Vec3,
    size,
    rotation: p.rotation,
    color,
    color2: colorAt(e.colors2, e.colorTimes, t),
    // longueur 2 : couchée à plat ; longueur 1 : allongée selon sa direction
    axis: e.flat ? [0, 2, 0] : e.aligned ? axisOf(p) : null,
    // les grandes lueurs restent derrière le corps : devant, elles le blanchiraient
    lift: p.lift && Math.max(size[0], size[1]) < p.lift * 3 ? p.lift : undefined,
    uv,
    // chaque particule part d'une case différente du grain, qui défile pendant sa vie (supposé)
    mask: e.mask && { texture: e.mask.texture, uv: [p.rotation % 1, t * e.mask.scroll * -1 + ((p.life * 0.37) % 1), e.mask.scale[0], e.mask.scale[1]] }
  }
}
