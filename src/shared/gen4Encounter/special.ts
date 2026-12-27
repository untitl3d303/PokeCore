// Combats doubles, Zone de Combat, Team Galaxie.
import { end, flash, lin, quad, shot, sprite, type Film } from './tasks'
import type { EncounterTables, Scene } from './types'
import { circleRadius } from './wild'

/** Angle final des coins qui se referment : un huitième de tour. */
const EIGHTH = Math.floor((45 * 0xffff) / 360)

/** Zone de Combat : la grosse Ball apparaît en fondu, rétrécit, un cercle se referme. */
export function* frontier(s: Scene): Film {
  yield shot(s)
  yield* flash(s, 16, 2)
  const fade = lin(0, 16, 12)
  const ball = sprite('ball', 128, 96, { alpha: 0 })
  s.sprites = [ball]
  yield shot(s)
  for (let k = 0; k <= 12; k++) {
    ball.alpha = fade(k) / 16
    yield shot(s)
  }
  const small = quad(1, 0.1, 1 / 4096, 6)
  const radius = circleRadius(256, 6)
  s.mask = { t: 'circle', r: radius(0), cy: 96 }
  yield shot(s)
  for (let k = 0; k <= 6; k++) {
    ball.sx = ball.sy = small(k)
    s.mask = { t: 'circle', r: radius(k + 1), cy: 96 }
    yield shot(s)
  }
  s.sprites = []
  yield* end(s, -16)
}

function* closeCross(s: Scene, steps: number): Film {
  yield shot(s)
  for (let k = 1; k <= steps; k++) {
    s.mask = { t: 'cross', angle: Math.trunc((EIGHTH * k) / steps) }
    yield shot(s)
  }
}

/** Combat double : quatre Balls partent du centre en croix, puis quatre coins noirs se referment. */
export function* double(s: Scene): Film {
  yield shot(s)
  yield* flash(s, 16, 2)
  const v = quad(0, 128, 0.1, 4)
  const h = quad(0, 160, 0.1, 4)
  const balls = [0, 1, 2, 3].map(() => sprite('small', 128, 96))
  s.sprites = balls
  yield shot(s)
  for (let k = 0; k <= 4; k++) {
    balls[0].y = 96 - v(k)
    balls[1].y = 96 + v(k)
    balls[2].x = 128 - h(k)
    balls[3].x = 128 + h(k)
    yield shot(s)
  }
  yield* closeCross(s, 8)
  s.sprites = []
  yield* end(s, -16)
}

/** Sbires Galaxie : six Balls fondent vers le centre de l'écran, puis les coins se referment. */
export function* grunt(s: Scene, balls: EncounterTables['balls']): Film {
  yield shot(s)
  yield* flash(s, -16, 2)
  const small = quad(2, 0.01, -0.4, 8)
  const starts: number[] = []
  let at = 0
  for (const b of balls) starts.push((at += b.delay + 1) - 1)
  const shown = balls.map((b) => sprite('small', b.x, b.y, { sx: 2, sy: 2 }))
  for (let f = 0; f <= starts[starts.length - 1] + 9; f++) {
    s.sprites = []
    balls.forEach((b, i) => {
      const k = f - starts[i]
      if (k < 0 || k >= 8) return
      const p = shown[i]
      p.x = quad(b.x, b.endX, b.vx, 8)(k)
      p.y = quad(b.y, b.endY, b.vy, 8)(k)
      p.sx = p.sy = small(k)
      p.rot = lin(0, b.rot, 8)(k) & 0xffff
      s.sprites.push(p)
    })
    yield shot(s)
  }
  yield* closeCross(s, 12)
  yield* end(s, -16)
}

/** Chefs Galaxie : le sigle apparaît, se brouille en mosaïque pendant que des secteurs noirs couvrent l'écran. */
export function* boss(s: Scene, fan: EncounterTables['fan']): Film {
  yield shot(s)
  yield* flash(s, 16, 2)
  const fade = lin(0, 16, 15)
  const logo = sprite('logo', 128, 96, { alpha: 0 })
  s.sprites = [logo]
  yield shot(s)
  for (let k = 0; k <= 15; k++) {
    logo.alpha = fade(k) / 16
    yield shot(s)
  }
  for (let i = 0; i < 16; i++) yield shot(s)
  const angles = fan.map(([a, b]) => [Math.floor((a * 0xffff) / 360), Math.floor((b * 0xffff) / 360)])
  const bar = { t: 'rect' as const, x: 0, y: 93, w: 256, h: 6 }
  s.paint = [bar]
  for (let k = 0; k <= 16; k++) {
    logo.mosaic = lin(0, 14, 16)(k)
    s.paint = [bar, { t: 'fan', wedges: angles.map(([a, b]) => [a, lin(a, b, 16)(k)]) }]
    yield shot(s)
  }
  s.sprites = []
  s.paint = []
  yield* end(s, -16)
}
