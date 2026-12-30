// Lecteur d'un effet : `startEffect(effet, acteurs)` puis `step(image)`, à 30 images par seconde.
import { anchor, DEFAULT_ACTORS, turn as rotate, yawOf } from './effectAnchors'
import { applyCommand, type Context } from './effectApply'
import { CMD, MEGA_COUNT, MEGA_FIRST } from './effectCommands'
import { advance, draw, emit } from './effectEmit'
import { params, type Sequence } from './effectSequence'
import { initialState, type State, type Thing } from './effectState'
import type { Actors, DrawnModel, Effect, EffectCamera, EffectEvent, EffectFrame, MonState } from './effectTypes'
import { worldMatrices } from './pose'
import type { Vec3 } from './types'

/** image de l'impact : première réaction de la cible (mouvement 16), sinon le signal 0x78 puis 0x74 */
export function impactFrame(sequence: Sequence): number | null {
  const first = (test: (w0: number, w1: number) => boolean, code: number): number | null => {
    for (const c of sequence.commands) if (c.code === code && test(params(c).int(0), params(c).int(1))) return c.start
    return null
  }
  return first((side, slot) => side === 1 && slot === 16, CMD.monMotionSlot) ?? first((side) => side === 1, CMD.hit) ?? first(() => true, CMD.hitMark)
}

/** Méga-Évolution : la forme change à la dernière réapparition du {#Mon} */
export function formFrame(effect: Effect): number | null {
  if (effect.id < MEGA_FIRST || effect.id >= MEGA_FIRST + MEGA_COUNT) return null
  const shown = effect.sequence.commands.filter((c) => c.code === CMD.monVisible && params(c).int(0) === 0 && params(c).int(1) === 1 && c.start > 0 && c.start < effect.sequence.duration)
  return shown.length ? shown[shown.length - 1].start : null
}

export interface EffectOptions {
  /** caméra du combat : point de départ et de retour des mouvements de caméra */
  camera?: EffectCamera
  seed?: number
}

export interface EffectPlayer {
  duration: number
  impact: number | null
  /** avance jusqu'à l'image demandée (depuis le début si elle est passée) et dit quoi montrer */
  step(frame: number): EffectFrame
}

export function startEffect(effect: Effect, actors: Actors = DEFAULT_ACTORS, options: EffectOptions = {}): EffectPlayer {
  const { sequence } = effect
  // une séquence peut porter plusieurs caméras (10 et 13, 20 et 21...) : on suit la première (supposé)
  const views = sequence.commands.filter((c) => c.code === CMD.camera && c.parent).map((c) => c.parent)
  const context: Context = { actors, home: options.camera ?? null, seed: options.seed ?? 1 + effect.id, variant: views.length ? Math.min(...views) : 0 }
  const impact = impactFrame(sequence)
  const form = formFrame(effect)
  let state = initialState()
  let next = 0
  let events: EffectEvent[] = []

  const yaw = yawOf(actors)

  /** position d'un os d'un objet modèle, à son image de mouvement */
  const bonePosition = (o: Thing, name: string, frame: number): Vec3 | null => {
    const motion = o.motion === null ? undefined : effect.motions[o.motion]
    for (const model of effect.models[o.resource]?.models ?? []) {
      const i = model.bones.findIndex((b) => b.name === name)
      if (i < 0) continue
      const world = worldMatrices(model, motion, motionFrame(o, frame))
      const local = rotate([world[i * 12 + 3] * o.scale[0], world[i * 12 + 7] * o.scale[1], world[i * 12 + 11] * o.scale[2]], yaw + (o.rotation[1] * Math.PI) / 180)
      return [o.position[0] + local[0], o.position[1] + local[1], o.position[2] + local[2]]
    }
    return null
  }

  const motionFrame = (o: Thing, frame: number): number => {
    const motion = o.motion === null ? undefined : effect.motions[o.motion]
    if (!motion) return 0
    const t = frame - o.motionStart
    return motion.loop ? t % Math.max(1, motion.frames) : Math.min(t, motion.frames)
  }

  const advanceOne = (): void => {
    const f = ++state.frame
    for (const [key, o] of state.models) if (f > o.end) state.models.delete(key)
    for (const [key, o] of state.particleThings) if (f > o.end) state.particleThings.delete(key)
    for (const [key, o] of state.clouds) if (f > o.end) state.clouds.delete(key)
    const due: typeof sequence.commands = []
    while (next < sequence.commands.length && sequence.commands[next].start <= f) due.push(sequence.commands[next++])
    // les créations d'abord : des réglages de la même image peuvent les précéder
    const creates = (code: number): number => (code === CMD.particle || code === CMD.model || code === CMD.cloud ? 0 : 1)
    due.sort((a, b) => creates(a.code) - creates(b.code))
    for (const c of due) applyCommand(state, c, context, events)
    for (const w of [...state.tweens]) {
      w.apply(w.end > w.start ? Math.min(1, (f - w.start) / (w.end - w.start)) : 1)
      if (f >= w.end) {
        w.done?.()
        state.tweens.splice(state.tweens.indexOf(w), 1)
      }
    }
    state.particles = state.particles.filter(advance)
    for (const o of state.particleThings.values()) {
      if (o.follow) o.position = anchor(actors, o.follow.side, o.follow.point, state.mons[o.follow.side].move)
      if (o.bone) {
        const parent = state.models.get(o.bone.object)
        const at = parent && bonePosition(parent, o.bone.name, f)
        if (at) o.position = at
      }
      for (const e of effect.particles[o.resource]?.emitters ?? [])
        emit(e, o.resource, f - o.born, { position: o.position, scale: o.scale, yaw, lift: (o.lift ?? 0) * 1.5 }, o.random, state.particles)
    }
    if (f === impact) events.push({ type: 'impact' })
    if (f === form) events.push({ type: 'form', side: 0 })
  }

  const monState = (m: State['mons'][0]): MonState => ({
    offset: [m.move[0] + m.shake[0], m.move[1] + m.shake[1], m.move[2] + m.shake[2]],
    scale: [...m.scale] as Vec3,
    rotation: [...m.rotation] as Vec3,
    visible: m.visible,
    tint: m.tint ? [...m.tint] : null,
    motionSpeed: m.motionSpeed
  })

  return {
    duration: sequence.duration,
    impact,
    step(frame) {
      if (frame < state.frame) {
        state = initialState()
        next = 0
      }
      events = []
      while (state.frame < frame) advanceOne()
      const f = state.frame
      const models: DrawnModel[] = []
      for (const [key, o] of state.models) {
        if (!effect.models[o.resource]) continue
        models.push({
          key,
          resource: o.resource,
          position: [...o.position] as Vec3,
          rotation: [(o.rotation[0] * Math.PI) / 180, yaw + (o.rotation[1] * Math.PI) / 180, (o.rotation[2] * Math.PI) / 180],
          scale: [...o.scale] as Vec3,
          motion: o.motion !== null && effect.motions[o.motion] ? o.motion : null,
          motionFrame: motionFrame(o, f)
        })
      }
      let piece = 1000
      for (const o of state.clouds.values()) {
        if (!effect.models[o.resource]) continue
        for (const q of o.pieces) {
          if (f < q.born || f >= q.born + o.life) continue
          models.push({
            key: piece++,
            resource: o.resource,
            position: [o.position[0] + q.offset[0], o.position[1] + q.offset[1], o.position[2] + q.offset[2]],
            rotation: [...q.rotation] as Vec3,
            scale: [...o.scale] as Vec3,
            motion: null,
            motionFrame: 0
          })
        }
      }
      const over = f >= sequence.duration
      return {
        frame: f,
        done: over && !state.particles.length,
        models,
        particles: state.particles.map(draw),
        attacker: monState(state.mons[0]),
        defender: monState(state.mons[1]),
        camera: state.camera,
        screen: { color: [...state.color], shake: state.shake[1], sway: state.shake[0] },
        events
      }
    }
  }
}
