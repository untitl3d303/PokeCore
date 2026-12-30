// « playEffect » : joue un effet (attaque, statut, Méga-Évolution...) dans la scène. Dessin par une couche du
// moteur ; les ordres aux {#Mon}, la caméra, le voile et la secousse passent par le moteur.
import { MEGA_COUNT, MEGA_FIRST } from '../../../../shared/n3ds/effectCommands'
import { startEffect } from '../../../../shared/n3ds/effectPlayer'
import type { Actors, Effect, EffectCamera, EffectEvent, EffectFrame, MonState } from '../../../../shared/n3ds/effectTypes'
import { motionFor, SLOT } from '../../../../shared/n3ds/motionSlots'
import type { Scene3DEngine } from '../engine'
import { placement } from '../math3d'
import type { Mon } from '../mon'
import type { Camera, EffectContext, EffectLayer, Vec3 } from '../types'
import { fitCamera } from './fit'
import { actorsOf, type EffectTargets } from './actors'
import { modelMatrix } from './models'
import { preparedFor, releaseEffect, type Prepared } from './prepared'
import { soundTrack, type PlaySound } from './sounds'

export type { EffectTargets } from './actors'

export interface PlayEffectOptions {
  /** instant du coup ; appelé une fois et une seule, à la fin si l'effet n'en a pas */
  onImpact?: () => void
  /** rend la poignée du son : la séquence règle son volume et l'arrête */
  onSound?: PlaySound
  /** Méga-Évolution : c'est le moment de remplacer le modèle (engine.addMon avec le même identifiant) */
  onForm?: (monId: string) => void
  /** 1 = vitesse de la console (30 images par seconde) */
  speed?: number
  /** false : la caméra du combat ne bouge pas */
  camera?: boolean
  /** les {#Mon} restent comme ils sont : seuls les objets et les particules sont joués */
  keep?: boolean
  /** idem pour le seul camp qui agit (le lanceur d'une Ball) */
  keepAttacker?: boolean
  /** places données d'avance (un des deux camps peut être vide) */
  actors?: Actors
  /** à chaque image jouée */
  onFrame?: (frame: number) => void
}

export interface Playback {
  /** tenue quand tout est fini et la scène remise en état (aussi après cancel) */
  done: Promise<void>
  cancel(): void
}

/** durée du retour à la caméra du combat, secondes */
const RETURN = 0.35
/** les dernières particules ne prolongent pas l'effet au-delà (images) */
const TAIL = 45
/** hauteur la plus basse de la caméra d'un effet */
const FLOOR = 12
/** images d'une Méga-Évolution entre la disparition du {#Mon} et l'éclatement de la sphère */
const SPHERE = [54, 92]

const eyeOf = (c: Camera): EffectCamera => ({
  eye: [c.target[0] + Math.sin(c.yaw) * Math.cos(c.pitch) * c.distance, c.target[1] + Math.sin(c.pitch) * c.distance, c.target[2] + Math.cos(c.yaw) * Math.cos(c.pitch) * c.distance],
  target: [...c.target]
})

export function playEffect(engine: Scene3DEngine, effect: Effect, targets: EffectTargets, options: PlayEffectOptions = {}): Playback {
  const speed = options.speed ?? 1
  let resolve!: () => void
  const done = new Promise<void>((r) => (resolve = r))
  const actors = options.actors ?? actorsOf(engine, targets)
  if (!actors) {
    options.onImpact?.()
    resolve()
    return { done, cancel: () => {} }
  }

  let base = engine.camera
  let written: Camera | null = null
  let held: EffectCamera | null = null
  let back = 0
  const player = startEffect(effect, actors, { camera: eyeOf(base) })
  const seen = new Set<Mon>()
  let time = 0
  let frame: EffectFrame = player.step(0)
  let impacted = false
  let finished = false
  let ready: Prepared | null = null
  const sounds = soundTrack(options.onSound, speed)
  const impact = (): void => {
    if (!impacted) options.onImpact?.()
    impacted = true
  }

  const sides = (): { id: string; side: 0 | 1 }[] => [{ id: targets.attacker, side: 0 }, ...targets.defenders.filter((id) => id !== targets.attacker).map((id) => ({ id, side: 1 as const }))]

  const control = (mon: Mon, state: MonState): void => {
    seen.add(mon)
    const { position, yaw, scale } = mon.place
    const at = position.map((v, k) => v + state.offset[k]) as Vec3
    mon.matrix = modelMatrix(at, [0, yaw + state.rotation[1], 0], state.scale.map((s) => s * scale) as Vec3)
    // Méga-Évolution : caché tant que la sphère est entière (à nous : un grand {#Mon} la traverserait)
    const sphere = mega && mon === engine.mon(targets.attacker) && frame.frame >= SPHERE[0] && frame.frame < SPHERE[1]
    mon.masked = !state.visible || sphere
    mon.flash = state.tint ? [...state.tint] : [0, 0, 0, 0]
    mon.timeScale = state.motionSpeed * speed
  }

  const play = (id: string, slots: number[]): void => {
    const mon = engine.mon(id)
    const slot = slots.find((s) => mon?.animator.has(s))
    if (mon && slot !== undefined) mon.play(slot, { loop: false, then: SLOT.idle, fade: 0.12 })
  }

  const handle = (e: EffectEvent): void => {
    if (e.type === 'impact') impact()
    else if (e.type === 'sound' || e.type === 'soundVolume' || e.type === 'soundStop') sounds.handle(e)
    else if (e.type === 'form') options.onForm?.(targets.attacker)
    else
      for (const { id, side } of sides()) {
        if (side !== e.side) continue
        if (e.type === 'motion') play(id, [e.slot])
        else if (e.kind === 'physical') play(id, [SLOT.physical, SLOT.physicalAlt, SLOT.special])
        else play(id, [SLOT.special, SLOT.specialAlt, SLOT.physical])
      }
  }

  const mega = effect.id >= MEGA_FIRST && effect.id < MEGA_FIRST + MEGA_COUNT

  /** gros plan sur un camp : l'autre, s'il est devant et remplit l'écran, est caché (à nous) */
  const unmask = (eye: Vec3): void => {
    const mine = engine.mon(targets.attacker)
    const theirs = targets.defenders.flatMap((id) => (id === targets.attacker ? [] : (engine.mon(id) ?? [])))
    if (!mine || !theirs.length) return
    const gap = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const aim = frame.camera!.target
    const blocks = (mon: Mon, other: Mon): boolean => {
      const at = mon.anchorWorld('center'), to = other.anchorWorld('center')
      if (gap(at, aim) < gap(to, aim) * 1.5) return false
      const look = aim.map((v, k) => v - eye[k]) as Vec3
      const along = at.reduce((s, v, k) => s + (v - eye[k]) * look[k], 0) / (gap(aim, eye) ** 2 || 1)
      return along > 0 && along < 0.8 && (mon.bounds.radius * mon.place.scale) / gap(at, eye) > 0.4
    }
    // noté avant d'être caché : la fin de l'effet le remet
    const hide = (mon: Mon): void => {
      seen.add(mon)
      mon.masked = true
    }
    if (blocks(mine, theirs[0])) hide(mine)
    for (const mon of theirs) if (blocks(mon, mine)) hide(mon)
  }

  /** la caméra d'un effet peut se trouver dans un voisin : on le cache (la Méga-Évolution les cache tous) */
  const clear = (): void => {
    const eye = eyeOf(engine.camera).eye
    for (const id of engine.monIds()) {
      const mon = engine.mon(id)
      if (!mon || id === targets.attacker) continue
      seen.add(mon)
      const hit = targets.defenders.includes(id)
      const at = mon.anchorWorld('center')
      const inside = !!written && Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]) < mon.bounds.radius * mon.place.scale
      mon.masked = inside || mega || (hit && !frame.defender.visible)
    }
    if (written && frame.camera) unmask(eye)
  }

  const look = (seconds: number): void => {
    // la caméra du combat a pu être animée par l'écran depuis l'image précédente
    if (engine.camera !== written) base = engine.camera
    const wanted = options.camera === false || finished ? null : frame.camera
    if (wanted) {
      held = { eye: [...wanted.eye], target: [...wanted.target] }
      back = RETURN
    } else if (back > 0) back = Math.max(0, back - seconds)
    const shake = finished ? 0 : frame.screen.shake
    const sway = finished ? 0 : frame.screen.sway
    if (!held || (!wanted && back <= 0)) {
      held = null
      if (!shake && !sway) {
        if (written) engine.camera = base
        written = null
        return
      }
    }
    const home = eyeOf(base)
    const k = wanted || !held ? 1 : (back / RETURN) ** 2 * (3 - 2 * (back / RETURN))
    const from = held ?? home
    const mix = (a: Vec3, b: Vec3): Vec3 => a.map((v, i) => v + (b[i] - v) * k) as Vec3
    const eye = mix(home.eye, from.eye), target = mix(home.target, from.target)
    const grown = mega && !finished ? engine.mon(targets.attacker) : undefined
    if (grown) fitCamera(eye, target, grown, base.fov, engine.aspect)
    // sous le sol il n'y a rien (la moitié de l'image deviendrait un aplat) : la caméra reste au-dessus (à nous)
    eye[1] = Math.max(eye[1], FLOOR)
    eye[1] += shake
    target[1] += shake
    // de côté : perpendiculaire au regard
    const length = Math.hypot(target[0] - eye[0], target[2] - eye[2]) || 1
    const aside = [(eye[2] - target[2]) / length, (target[0] - eye[0]) / length]
    for (const v of [eye, target]) {
      v[0] += aside[0] * sway
      v[2] += aside[1] * sway
    }
    engine.lookFrom(eye, target)
    engine.camera.fov = base.fov
    written = engine.camera
  }

  const restore = (): void => {
    for (const mon of seen) {
      mon.matrix = placement(mon.place.position, mon.place.yaw, mon.place.scale)
      mon.masked = false
      mon.flash = [0, 0, 0, 0]
      mon.timeScale = 1
    }
    engine.veil = [0, 0, 0, 0]
  }

  const end = (): void => {
    if (written && engine.camera === written) engine.camera = base
    written = null
    restore()
    remove()
    resolve()
  }

  const layer: EffectLayer & { warm(): boolean } = {
    warm: () => !!ready?.warm,
    update(seconds) {
      // le temps de l'effet ne part qu'une fois tout préparé
      // le temps de l'effet ne part qu'une fois tout préparé
      if (!finished && ready?.warm) {
        time += seconds * 30 * speed
        const next = Math.floor(time)
        // une image à la fois : aucun événement n'est sauté
        for (let f = frame.frame + 1; f <= next; f++) {
          frame = player.step(f)
          frame.events.forEach(handle)
          options.onFrame?.(f)
          if (f >= player.duration) sounds.release(false)
          if (frame.done || f >= player.duration + TAIL) {
            finished = true
            impact()
            restore()
            sounds.release(false)
            break
          }
        }
        if (!finished) {
          for (const { id, side } of sides()) {
            const mon = engine.mon(id)
            if (mon && !options.keep && !(options.keepAttacker && !side)) control(mon, side ? frame.defender : frame.attacker)
          }
          engine.veil = [...frame.screen.color]
        }
      }
      look(seconds * speed)
      if (!finished && !options.keep) clear()
      if (finished && !held) end()
    },
    draw(context) {
      if (finished) return
      ready = preparedFor(engine, effect, context)
      if (!ready.warm) return ready.step(context)
      ready.models.draw(context, frame.models, frame.frame)
      ready.particles.draw(context, frame.particles)
    },
    dispose(gl) {
      // la préparation reste avec l'effet pour la prochaine fois, sauf si la puce a tout perdu
      if (gl.isContextLost()) releaseEffect(effect)
      ready = null
      // retiré avant la fin (scène fermée) : rien ne doit continuer à sonner
      if (!finished) sounds.release(true)
    }
  }
  const remove = engine.addEffects(layer)

  return {
    done,
    cancel() {
      sounds.release(true)
      if (finished && !held) return
      finished = true
      held = null
      end()
    }
  }
}
