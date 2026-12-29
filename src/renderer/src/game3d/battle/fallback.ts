// Repli à nous quand la séquence d'une attaque manque : le mouvement du modèle, un élan pour le contact, un éclat
// de la couleur du type.
import { TYPE_COLOR } from '@shared/battle'
import type { Action } from '../../../../shared/n3ds/motionSlots'
import type { ScreenPoint, Vec3 } from '../types'
import type { Playing, Presenter } from './director'
import { ball, burst } from './fx'
import { easeInOut, type Tweens } from './tween'

export interface FallbackStage {
  layer: HTMLElement
  tweens: Tweens
  speed: number
  act(key: string, action: Action): unknown
  point(key: string): ScreenPoint
  pixels(key: string): number
  /** écarte un combattant de sa place */
  shift(key: string, offset: Vec3): void
  positionOf(key: string): Vec3 | null
}

export function fallbackAttack(stage: FallbackStage, event: Parameters<Presenter['move']>[0], key: string, targets: string[]): Playing {
  const { category, type } = event.move
  const color = TYPE_COLOR[type] ?? '#f0a8d8'
  const { tweens, layer, speed } = stage
  stage.act(key, category === 'Physical' ? 'physical' : 'special')
  let hit!: () => void
  const impact = new Promise<void>((r) => (hit = r))
  const from = stage.positionOf(key)
  const on = targets.length ? targets : [key]
  const strike = (t: string, size: number, ms: number): void => void burst(layer, stage.point(t), color, stage.pixels(t) * size, ms / speed)
  const done = (async () => {
    if (category === 'Physical' && from && targets.length) {
      const to = targets.map((t) => stage.positionOf(t)!).reduce((s, p) => [s[0] + p[0] / targets.length, 0, s[2] + p[2] / targets.length], [0, 0, 0])
      const step: Vec3 = [(to[0] - from[0]) * 0.55, 0, (to[2] - from[2]) * 0.55]
      await tweens.run(0.45, (t) => stage.shift(key, step.map((v) => v * easeInOut(t)) as Vec3))
      hit()
      for (const t of targets) strike(t, 0.9, 450)
      await tweens.run(0.45, (t) => stage.shift(key, step.map((v) => v * (1 - easeInOut(t))) as Vec3))
    } else if (category === 'Status') {
      for (const t of on) strike(t, 1.1, 700)
      await tweens.run(0.45, () => {})
      hit()
      await tweens.run(0.25, () => {})
    } else {
      await tweens.run(0.3, () => {})
      for (const t of on) void ball(layer, stage.point(key), stage.point(t), color, Math.max(60, stage.pixels(t) * 0.35), 400 / speed)
      await tweens.run(0.4, () => {})
      hit()
      for (const t of on) strike(t, 0.9, 450)
      await tweens.run(0.3, () => {})
    }
  })().finally(hit)
  return { impact, done }
}
