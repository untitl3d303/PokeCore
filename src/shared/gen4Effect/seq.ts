// Petite mise en scène d'une créature : des étapes (durée, pose à atteindre) jouées l'une après l'autre.
import { shake } from './tasks'
import type { G4Vm } from './vm'

export interface Pose {
  x?: number // décalage par rapport à la place de départ
  y?: number
  sx?: number
  sy?: number
  rot?: number
  alpha?: number
}
export type Step = [frames: number, to?: Pose]

const REST: Required<Pose> = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, alpha: 1 }

/** Pieds fixes quand la créature change de hauteur (image de 80 pixels). */
export function seq(vm: G4Vm, b: number, steps: Step[], done?: () => void): void {
  const base = vm.monAt(b)
  const m = vm.mons[b]
  let from: Required<Pose> = { ...REST }
  let i = 0
  let t = 0
  vm.start(() => {
    const step = steps[i]
    if (!step) return false
    const [frames, to] = step
    const k = ++t / Math.max(1, frames)
    const goal = { ...from, ...to }
    const at = (n: keyof Pose): number => from[n] + (goal[n] - from[n]) * Math.min(1, k)
    m.sx = at('sx')
    m.sy = at('sy')
    m.rot = at('rot')
    m.alpha = at('alpha')
    vm.moveMon(b, base.x + at('x'), base.y + at('y') + Math.round(40 * (1 - m.sy)))
    if (t < frames) return true
    from = goal
    t = 0
    if (++i < steps.length) return true
    Object.assign(m, { sx: 1, sy: 1, rot: 0, alpha: 1 })
    vm.moveMon(b, base.x, base.y)
    done?.()
    return false
  })
}

export function shakeMon(vm: G4Vm, b: number, ex: number, ey: number, interval: number, amount: number): void {
  const base = vm.monAt(b)
  const next = shake(ex, ey, interval, amount)
  vm.start(() => {
    const p = next()
    vm.moveMon(b, base.x + (p?.x ?? 0), base.y + (p?.y ?? 0))
    return p !== null
  })
}

/** Teinte d'une créature : force (0-16) montant puis redescendant, `times` fois sur `frames` images chacune. */
export function blink(vm: G4Vm, b: number, color: number, force: number, times: number, frames = 8): void {
  let t = 0
  vm.start(() => {
    const k = Math.sin(((++t % frames) / frames) * Math.PI)
    const over = t >= times * frames
    vm.mons[b].tint = over ? null : { color, amount: (k * force) / 16 }
    return !over
  })
}
