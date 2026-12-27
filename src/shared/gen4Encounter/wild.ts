// Créatures sauvages : herbe (bandes), eau (ondulation puis bandes), grotte (cercle). `high` : adversaire plus fort.
import { end, flash, flashLevels, quad, shot, type Film } from './tasks'
import type { Scene } from './types'

export function* grass(s: Scene, high: boolean): Film {
  const rows = high ? 2 : 5
  const back = high ? -3 : -2
  yield shot(s)
  yield* flash(s, high ? 16 : -16, 2)
  yield shot(s)
  const recoil = quad(0, back, -12, 7)
  const d0 = s.cam.d
  const away = quad(d0, d0 + 50, 30, 6)
  for (let k = 0; k <= 6; k++) {
    s.cam.d = away(k)
    s.slice = { x: recoil(k), rows }
    yield shot(s)
  }
  const out = quad(back, 255, 30, 6)
  const d1 = s.cam.d
  const near = high ? quad(d1, d1 - 50, -255, 6) : quad(d1, d1 - 30, -100, 6)
  for (let k = 0; k <= 6; k++) {
    s.cam.d = near(k)
    s.slice = { x: out(k), rows }
    yield shot(s)
  }
  yield shot(s)
  yield* end(s, -16)
}

/** Ondulation : à chaque image, une sinusoïde de 12 points qui avance de 8 lignes. */
export function waves(frame: number, periods: number, amplitude: number): number[] {
  const step = Math.floor(0xffff / 192) * periods
  return Array.from({ length: 192 }, (_, line) => {
    const i = (8 * frame + line) % 192
    return Math.floor(amplitude * Math.sin((((i * step) & 0xffff) / 0x10000) * 2 * Math.PI))
  })
}

export function* water(s: Scene, high: boolean): Film {
  const levels = flashLevels(high ? 16 : -16, 2)
  yield shot(s)
  // l'ondulation démarre pendant les éclairs
  for (let f = 0; f <= 24; f++) {
    s.bright = levels[f] ?? 0
    s.shake = f >= 12 ? waves(f - 12, high ? 3 : 2, high ? 15 : 12) : null
    yield shot(s)
  }
  s.bright = 0
  for (let k = 0; k <= 8; k++) {
    s.shake = waves(13 + k, high ? 3 : 2, high ? 15 : 12)
    s.mask = { t: 'bands', fill: k / 8 }
    yield shot(s)
  }
  yield* end(s, -16)
}

/** Rayon du cercle qui se referme (la console compte en 128es). */
export const circleRadius = (from: number, steps: number) => (k: number): number =>
  (from * 128 + Math.min(k, steps - 1) * Math.trunc((-from * 128) / steps)) >> 7

export function* cave(s: Scene, high: boolean): Film {
  yield shot(s)
  yield* flash(s, high ? 16 : -16, 2)
  const d0 = s.cam.d
  const dive = high ? quad(d0, d0 - 800, -5, 12) : quad(d0, d0 - 400, -2, 12)
  const radius = circleRadius(256, 12)
  s.mask = { t: 'circle', r: radius(0), cy: 96 }
  yield shot(s)
  for (let k = 0; k <= 11; k++) {
    s.cam.d = dive(k)
    s.mask = { t: 'circle', r: radius(k + 1), cy: 96 }
    yield shot(s)
  }
  yield* end(s, -16)
}

