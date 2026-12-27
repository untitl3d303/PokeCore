// Créatures mythiques (la caméra saute de point de vue en point de vue) et légendaires (elle s'éloigne puis plonge).
import { end, flash, lin, quad, shot, type Film } from './tasks'
import type { EncounterTables, Scene } from './types'

function* whiteOut(s: Scene, steps: number): Film {
  yield shot(s)
  for (let k = 1; k <= steps; k++) {
    s.bright = k === steps ? 16 : (k * Math.trunc((16 * 128) / steps)) >> 7
    yield shot(s)
  }
}

export function* mythical(s: Scene, camera: EncounterTables['camera']): Film {
  yield shot(s)
  yield* flash(s, 16, 1)
  s.blur = { a: 3, b: 15 }
  yield shot(s)
  for (const view of camera) {
    for (let i = 0; i < view.delay; i++) yield shot(s)
    s.cam = { d: s.cam.d, pitch: view.pitch, yaw: view.yaw, fov: view.fov }
    yield shot(s)
  }
  yield* whiteOut(s, 10)
  yield* end(s, 16)
}

export function* legendary(s: Scene): Film {
  yield shot(s)
  yield* flash(s, 16, 1)
  s.blur = { a: 5, b: 13 }
  const open = lin(s.cam.fov, s.cam.fov + 0x100, 40)
  yield shot(s)
  for (let k = 0; k <= 40; k++) {
    s.cam.fov = open(k)
    yield shot(s)
  }
  for (let i = 0; i < 6; i++) yield shot(s)
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 2350, 0.5, 8)
  for (let k = 0; k <= 8; k++) {
    s.cam.d = dive(k)
    yield shot(s)
  }
  yield* whiteOut(s, 60)
  yield* end(s, 16)
}
