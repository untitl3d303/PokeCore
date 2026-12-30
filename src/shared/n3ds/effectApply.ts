// Exécution d'une commande sur l'état.
import { anchor, turn, yawOf } from './effectAnchors'
import { CMD, PHYSICAL_MOTIONS } from './effectCommands'
import { params, type Command } from './effectSequence'
import { lerp, thing, type State, type Thing } from './effectState'
import type { Actors, EffectCamera, EffectEvent, Side } from './effectTypes'
import type { Vec3, Vec4 } from './types'

export interface Context {
  actors: Actors
  home: EffectCamera | null
  seed: number
  /** variante de caméra suivie (parent des commandes de caméra) ; 0 : la séquence n'en a pas */
  variant: number
}

/** face à un géant, l'attaquant s'arrête à son bord au lieu d'entrer dedans (à nous) */
function keepApart(goal: Vec3, actors: Actors, side: Side, to: Side): void {
  const [mine, other] = side === 1 ? [actors.defender, actors.attacker] : [actors.attacker, actors.defender]
  const target = to === 1 ? actors.defender : actors.attacker
  const room = ((mine.radius ?? 0) + (other.radius ?? 0)) * 0.6
  const dx = goal[0] - target.position[0], dz = goal[2] - target.position[2]
  const at = Math.hypot(dx, dz)
  if (at >= room) return
  const bx = mine.position[0] - target.position[0], bz = mine.position[2] - target.position[2]
  const b = Math.hypot(bx, bz) || 1
  goal[0] = target.position[0] + (bx / b) * room
  goal[2] = target.position[2] + (bz / b) * room
}

export function applyCommand(state: State, c: Command, context: Context, events: EffectEvent[]): void {
  const p = params(c)
  const { actors } = context
  const yaw = yawOf(actors)
  const side: Side = p.int(0) === 1 ? 1 : 0
  const mon = state.mons[side]
  const vec = (w: number): Vec3 => [p.float(w), p.float(w + 1), p.float(w + 2)]
  const turned = (v: Vec3): Vec3 => turn(v, yaw)
  const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  const tween = (key: string, apply: (t: number) => void, done?: () => void): void => {
    state.tweens = state.tweens.filter((w) => w.key !== key)
    state.tweens.push({ key, start: c.start, end: Math.max(c.start, c.end), apply, done })
  }
  const slide = <T extends number[]>(key: string, from: T, to: NoInfer<T>, set: (v: T) => void): void => tween(key, (t) => set(lerp(from, to, t)))

  /** position d'un objet : côté, point, décalage */
  const place = (map: Map<number, Thing>, kind: string): void => {
    const o = map.get(c.object)
    if (!o) return
    const who: Side = p.int(0) === 1 ? 1 : 0
    const point = p.int(1)
    const target = point === 16 ? [...o.position] as Vec3 : anchor(actors, who, point, state.mons[who].move)
    o.bone = null
    slide(`${kind}pos${c.object}`, [...o.position] as Vec3, add(target, turned(vec(2))), (v) => (o.position = v))
  }

  switch (c.code) {
    case CMD.particle:
      state.particleThings.set(c.object, thing(p.int(0), c.start, c.end, context.seed + c.start * 131 + c.object * 7 + p.int(0), anchor(actors, 0, 0, state.mons[0].move)))
      break
    case CMD.model:
      state.models.set(c.object, thing(p.int(0), c.start, c.end, context.seed, anchor(actors, 0, 0, state.mons[0].move)))
      break
    case CMD.cloud: {
      const count = Math.min(40, Math.max(1, p.int(5)))
      const base = thing(p.int(0), c.start, c.end, context.seed + c.start, anchor(actors, 0, 0, state.mons[0].move))
      const span = Math.max(1, p.int(10))
      const volume = vec(13)
      const spread = (n: number): number => (base.random() * 2 - 1) * n
      const pieces = Array.from({ length: count }, (_, i) => ({
        born: c.start + Math.floor((i * span) / count),
        offset: [spread(volume[0]), spread(volume[1]), spread(volume[2])] as Vec3,
        rotation: [base.random() * 6.283, base.random() * 6.283, base.random() * 6.283] as Vec3
      }))
      state.clouds.set(c.object, { ...base, count, life: Math.max(1, p.int(6)), span, volume, pieces })
      break
    }
    case CMD.cloudPosition:
      place(state.clouds, 'c')
      break
    case CMD.particlePosition: {
      place(state.particleThings, 'p')
      // posée sur un point du corps (bouche, tête, milieu) ou à l'image même du coup : devant le corps (à nous)
      const o = state.particleThings.get(c.object)
      if (o && (state.hitAt[side] === c.start || ![0, 15, 16].includes(p.int(1)))) o.lift = (side === 1 ? actors.defender : actors.attacker).radius ?? 0
      break
    }
    case CMD.hit:
      state.hitAt[side] = c.start
      break
    case CMD.modelPosition:
      place(state.models, 'm')
      break
    case CMD.particleScale:
    case CMD.modelScale: {
      const kind = c.code === CMD.modelScale ? 'm' : 'p'
      const o = (kind === 'm' ? state.models : state.particleThings).get(c.object)
      if (o) slide(`${kind}size${c.object}`, [...o.scale] as Vec3, vec(0), (v) => (o.scale = v))
      break
    }
    case CMD.modelRotate: {
      const o = state.models.get(c.object)
      if (o) slide(`mrot${c.object}`, [...o.rotation] as Vec3, vec(0), (v) => (o.rotation = v))
      break
    }
    case CMD.modelMotion: {
      const o = state.models.get(c.object)
      if (o) {
        o.motion = p.int(0)
        o.motionStart = c.start
      }
      break
    }
    case CMD.particleStop:
      state.particleThings.delete(c.object)
      break
    case CMD.attachBone: {
      const o = state.particleThings.get(c.object)
      if (o) o.bone = p.int(0) >= 0 ? { object: c.parent, name: p.text(4) } : null
      break
    }
    case CMD.follow: {
      const o = state.particleThings.get(c.object)
      if (o) o.follow = p.int(0) ? { side: p.int(1) === 1 ? 1 : 0, point: p.int(2) } : null
      break
    }
    case CMD.monMove: {
      const to: Side = p.int(1) === 1 ? 1 : 0
      const home = (side === 1 ? actors.defender : actors.attacker).position
      const base: Vec3 = p.int(2) === 16 ? add(home, mon.move) : (to === 1 ? actors.defender : actors.attacker).position
      const goal = add(base, turned(vec(3)))
      if (to !== side) keepApart(goal, actors, side, to)
      slide(`move${side}`, [...mon.move] as Vec3, [goal[0] - home[0], goal[1] - home[1], goal[2] - home[2]] as Vec3, (v) => (mon.move = v))
      break
    }
    case CMD.monShift:
      slide(`move${side}`, [...mon.move] as Vec3, turned(vec(1)), (v) => (mon.move = v))
      break
    case CMD.monReturn:
      slide(`move${side}`, [...mon.move] as Vec3, [0, 0, 0] as Vec3, (v) => (mon.move = v))
      break
    case CMD.monReset:
      for (const m of state.mons) Object.assign(m, { move: [0, 0, 0], scale: [1, 1, 1], rotation: [0, 0, 0], visible: true, tint: null, motionSpeed: 1 })
      break
    case CMD.monScale:
      slide(`scale${side}`, [...mon.scale] as Vec3, vec(1), (v) => (mon.scale = v))
      break
    case CMD.monRotate:
      slide(`rot${side}`, [...mon.rotation] as Vec3, vec(1).map((d) => (d * Math.PI) / 180) as Vec3, (v) => (mon.rotation = v))
      break
    case CMD.monVisible:
      mon.visible = p.int(1) !== 0
      break
    case CMD.monSpeed:
      mon.motionSpeed = p.float(1)
      break
    case CMD.monTint: {
      const from = [p.float(1), p.float(2), p.float(3), p.float(4)] as Vec4
      const to = [p.float(5), p.float(6), p.float(7), p.float(8)] as Vec4
      tween(`tint${side}`, (t) => (mon.tint = lerp(from, to, t)), () => (mon.tint = to[3] > 0 ? to : null))
      break
    }
    case CMD.monShake: {
      const amplitude = vec(1)
      let n = 0
      tween(
        `shake${side}`,
        () => {
          n++
          mon.shake = amplitude.map((a, k) => a * (((n + k) & 1) === 0 ? 1 : -1)) as Vec3
        },
        () => (mon.shake = [0, 0, 0])
      )
      break
    }
    case CMD.monMotionSlot:
      events.push({ type: 'motion', side, slot: p.int(1) })
      break
    case CMD.monAttack:
      events.push({ type: 'attack', side, kind: PHYSICAL_MOTIONS.has(p.int(1)) ? 'physical' : 'special', code: p.int(1) })
      break
    case CMD.camera: {
      if (c.parent && c.parent !== context.variant) break
      const who: Side = p.int(0) === 1 ? 1 : 0
      const base = anchor(actors, who, p.int(1), state.mons[who].move)
      const to: EffectCamera = { eye: add(base, turned(vec(2))), target: add(base, turned(vec(5))) }
      // un plan posé d'un coup à la même image que le mouvement qui le suit en est le départ : sans cela la caméra
      // partirait de celle du combat et traverserait les {#Mon}
      const cut = state.tweens.findIndex((w) => w.key === 'camera' && w.end <= c.start)
      if (cut >= 0) state.tweens.splice(cut, 1)[0].apply(1)
      const from = state.camera ?? context.home ?? to
      tween('camera', (t) => (state.camera = { eye: lerp(from.eye, to.eye, t), target: lerp(from.target, to.target, t) }))
      break
    }
    case CMD.cameraReset: {
      if (c.parent && c.parent !== context.variant) break
      const from = state.camera
      const to = context.home
      if (!p.int(0) || !from) break
      tween(
        'camera',
        (t) => (state.camera = to ? { eye: lerp(from.eye, to.eye, t), target: lerp(from.target, to.target, t) } : from),
        () => (state.camera = null)
      )
      break
    }
    case CMD.screenShake: {
      // amplitude de départ, d'arrivée, durée d'un battement (non lue), axe : 1 = vertical (supposé)
      const from = p.float(0)
      const to = p.float(1)
      const axis = p.int(3) === 1 ? 1 : 0
      let n = 0
      tween(`screen${axis}`, (t) => (state.shake[axis] = (from + (to - from) * t) * (n++ & 1 ? -1 : 1)), () => (state.shake[axis] = 0))
      break
    }
    case CMD.backdrop:
      slide('backdrop', [...state.color] as Vec4, [p.float(0), p.float(1), p.float(2), p.float(3)] as Vec4, (v) => (state.color = v))
      break
    case CMD.sound:
    case CMD.soundTimed:
      events.push({ type: 'sound', id: p.int(0), volume: p.int(2), slot: c.object })
      break
    case CMD.soundVolume:
      events.push({ type: 'soundVolume', slot: c.object, from: p.int(0), to: p.int(1), frames: Math.max(0, c.end - c.start) })
      break
    case CMD.soundStop:
      events.push({ type: 'soundStop', slot: c.object, frames: Math.max(0, p.int(0)) })
      break
  }
}
