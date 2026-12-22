// Outils communs aux images 2D pilotées par une fonction.
import type { G4Vm } from './vm'
import type { G4Sprite } from './types'

export type Sprite = G4Sprite & { manager: number; auto: boolean }
export interface Ctx {
  vm: G4Vm
  s: Sprite
  a: { x: number; y: number } // créature de l'attaquant
  d: { x: number; y: number } // de la cible
  dir: number // +1 si l'attaquant est du côté du joueur
  v: number[]
  copy: () => Sprite
  run: (frames: number, f: (t: number) => void) => void
}

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * Math.max(0, Math.min(1, k))
export const fade = (t: number, frames: number, fadeIn = 8, fadeOut = 8): number => Math.max(0, Math.min(1, t / fadeIn, (frames - t) / fadeOut))
export const place = (s: Sprite, x: number, y: number): void => {
  s.x = Math.round(x)
  s.y = Math.round(y)
}

/** La créature `who` grossit jusqu'à `peak` puis revient, en `frames` images. */
export function swell(c: Ctx, b: number, peak: number, frames: number): void {
  const m = c.vm.mons[b]
  let t = 0
  c.vm.tasks.push(() => {
    const k = Math.sin((Math.min(++t, frames) / frames) * Math.PI)
    m.sx = m.sy = 1 + (peak - 1) * k
    return t < frames
  })
}

export function length(c: Ctx): number {
  const anim = c.vm.bundle.sheets[c.s.sheet]?.anims[0]
  return Math.max(30, Math.min(90, anim?.frames.reduce((n, f) => n + f.time, 0) ?? 30))
}
