// Champions d'Arène : éclair, bandeau qui entre en zigzag et défile, sigle « VS », portrait noir puis en couleurs.
import { end, flash, lin, quad, shot, sprite, type Film } from './tasks'
import type { Scene, Sprite } from './types'

/** Le sigle : trois contours arrivent l'un après l'autre en rétrécissant, puis le sigle plein. */
export function vsFrames(x: number, y: number): (k: number) => { sprites: Sprite[]; done: boolean } {
  const scale = lin(2000, 1000, 6)
  return (k) => ({
    sprites: [0, 1, 2, 3]
      .filter((i) => k >= i * 3)
      .map((i) => {
        const s = i === 3 ? 1 : scale(k - i * 3) / 1000
        return sprite(i === 3 ? 'vs' : 'vsLine', x, y, { sx: s, sy: s })
      }),
    done: k >= 15
  })
}

/** Portrait assombri : 14/16 de noir. */
export const SHADE = 14 / 16

export function* leader(s: Scene, stop = 214): Film {
  yield shot(s)
  yield* flash(s, 16, 1)
  let scroll = 0
  let edge = 255
  const roll = (): void => {
    s.banner = { scroll, edge }
    scroll = (scroll + 30) % 512
  }
  const wipe = lin(255, 0, 6)
  roll()
  yield shot(s)
  for (let k = 0; k <= 6; k++) {
    edge = wipe(k)
    roll()
    yield shot(s)
  }
  for (let i = 0; i < 11; i++) {
    roll()
    yield shot(s)
  }
  const vs = vsFrames(72, 74)
  for (let k = 0; ; k++) {
    const v = vs(k)
    s.sprites = v.sprites
    roll()
    yield shot(s)
    if (v.done) break
  }
  const enter = quad(272, stop, -64, 4)
  const face = sprite('face', 272, 66, { dim: SHADE })
  s.sprites.unshift(face)
  for (let k = 0; k <= 4; k++) {
    face.x = enter(k)
    roll()
    yield shot(s)
  }
  for (let i = 0; i < 11; i++) {
    roll()
    yield shot(s)
  }
  for (let k = 0; k <= 3; k++) {
    s.bright = lin(0, 16, 3)(k)
    if (k === 3) {
      face.dim = 0
      s.dim = 14 / 16
      s.name = { x: face.x - 92, y: 80 }
    }
    roll()
    yield shot(s)
  }
  for (let k = 0; k <= 3; k++) {
    s.bright = lin(16, 0, 3)(k)
    roll()
    yield shot(s)
  }
  for (let i = 0; i < 27; i++) {
    roll()
    yield shot(s)
  }
  for (let k = 1; k <= 15; k++) {
    s.bright = k === 15 ? 16 : (k * Math.trunc(2048 / 15)) >> 7
    roll()
    yield shot(s)
  }
  yield* end(s, 16)
}
