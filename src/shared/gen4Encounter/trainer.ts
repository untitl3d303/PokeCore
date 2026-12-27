// Dresseurs ordinaires : des Balls traversent l'écran ; l'effet dépend du lieu et de la force de l'adversaire.
import { end, flash, flashLevels, lin, quad, shot, sprite, type Film } from './tasks'
import type { Scene, Sprite } from './types'
import { circleRadius, waves } from './wild'

/** Herbe, adversaire moins fort : une grosse Ball tourne, grossit, puis s'ouvre en deux avec l'écran. */
export function* trainerGrassLow(s: Scene): Film {
  yield shot(s)
  yield* flash(s, -16, 2)
  const scale = quad(0.01, 1, 2 / 4096, 10)
  const turn = lin(0, 0xffff, 10)
  const balls = [sprite('ball', 128, 96), sprite('ball', 128, 96)]
  s.sprites = [balls[1], balls[0]]
  for (const b of balls) b.sx = b.sy = scale(0)
  yield shot(s)
  for (let k = 0; k <= 10; k++) {
    for (const b of balls) b.sx = b.sy = scale(k)
    balls[0].rot = turn(k) & 0xffff
    balls[1].rot = (turn(k) - 0x100) & 0xffff
    yield shot(s)
  }
  balls[0].img = 'ballTop'
  balls[1].img = 'ballBottom'
  balls[0].rot = balls[1].rot = 0
  yield shot(s)
  const open = quad(0, 255, 10, 6)
  const cut = quad(0, 255, 10, 6)
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 500, -10, 6)
  for (let k = 0; k <= 6; k++) {
    balls[0].x = 128 - open(k)
    balls[1].x = 128 + open(k)
    s.slice = { x: cut(k), rows: 96 }
    s.cam.d = dive(k)
    yield shot(s)
  }
  s.sprites = []
  yield* end(s, -16)
}

/** Herbe, plus fort : deux Balls se croisent en tournant, puis l'écran se coupe en deux. */
export function* trainerGrassHigh(s: Scene): Film {
  yield shot(s)
  yield* flash(s, 16, 2)
  const cross = lin(-192, 192, 8)
  const turn = lin(0, 0x1fffe, 8)
  const a = sprite('small', 0, 64)
  const b = sprite('small', 0, 128)
  s.sprites = [a, b]
  const place = (k: number): void => {
    a.x = 128 - cross(k)
    b.x = 128 + cross(k)
    a.rot = turn(k) & 0xffff
    b.rot = -turn(k) & 0xffff
  }
  place(0)
  yield shot(s)
  for (let k = 0; k <= 8; k++) {
    place(k)
    yield shot(s)
  }
  s.sprites = []
  const x = quad(0, 255, 1, 8)
  const y = quad(0, 96, 1, 8)
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 500, -10, 8)
  yield shot(s)
  for (let k = 0; k <= 8; k++) {
    s.mask = { t: 'split', x: Math.floor(x(k)), y: Math.floor(y(k)) }
    s.cam.d = dive(k)
    yield shot(s)
  }
  yield* end(s, -16)
}

/** Eau, moins fort : l'image ondule, deux Balls apparaissent en tournant puis rétrécissent. */
export function* trainerWaterLow(s: Scene): Film {
  const levels = flashLevels(-16, 2)
  let age = 0
  // lignes alternées deux par deux en sens opposés
  const ripple = (f: number): number[] => waves(f, 2, 12).map((v, line) => (Math.floor(line / 2) % 2 ? -v : v))
  yield shot(s)
  for (const level of levels) {
    s.bright = level
    if (age >= 12) s.shake = ripple(age - 12)
    age++
    yield shot(s)
  }
  const show = (): void => {
    if (age >= 12) s.shake = ripple(age - 12)
    age++
  }
  const fade = lin(0, 16, 8)
  const turn = lin(0, 0xffff, 8)
  const a = sprite('ball', 128, 96, { alpha: 0 })
  const b = sprite('ball', 128, 96, { alpha: 0 })
  s.sprites = [b, a]
  show()
  yield shot(s)
  for (let k = 0; k <= 8; k++) {
    a.alpha = b.alpha = fade(k) / 16
    a.rot = k < 8 ? turn(k) : 0
    b.rot = k < 8 ? turn(Math.max(0, k - 1)) : 0
    show()
    yield shot(s)
  }
  const small = quad(1, 0.01, 0.1, 8)
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 500, -10, 8)
  show()
  yield shot(s)
  for (let k = 0; k <= 8; k++) {
    const t = Math.min(k, 8) / 8
    a.sx = a.sy = b.sx = b.sy = small(k)
    s.cam.d = dive(k)
    s.mask = { t: 'grow', l: 128 * (1 - t), u: 96 * (1 - t), r: 128 + 127 * t, d: 96 + 96 * t }
    show()
    yield shot(s)
  }
  s.sprites = []
  yield* end(s, -16)
}

/** Eau, plus fort : trois Balls montent et laissent chacune une colonne noire. */
export function* trainerWaterHigh(s: Scene): Film {
  const levels = flashLevels(16, 2)
  let age = 0
  const water = (): void => {
    if (age >= 14) s.shake = waves(age - 14, 2, 12).map((v, line) => (Math.floor(line / 2) % 2 ? -v : v))
    age++
  }
  yield shot(s)
  for (const level of levels) {
    s.bright = level
    water()
    yield shot(s)
  }
  for (let i = 0; i < 6; i++) {
    water()
    yield shot(s)
  }
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 500, -10, 16)
  const rise = lin(231, -32, 6)
  const trail = lin(312, 0, 6)
  const columns = [{ x: 43, at: 0, way: 1 }, { x: 215, at: 5, way: -1 }, { x: 129, at: 8, way: 1 }]
  const balls: (Sprite | null)[] = [null, null, null]
  // la caméra n'avance qu'une fois les trois Balls parties
  for (let f = 0; f <= columns[2].at + 7; f++) {
    columns.forEach((c, i) => {
      const k = f - c.at
      if (k < 0) return
      if (k === 0) s.sprites.push((balls[i] = sprite('small', c.x, 231)))
      if (k > 6) return
      balls[i]!.y = rise(k)
      balls[i]!.rot = (c.way * lin(0, 0xffff, 6)(k)) & 0xffff
      s.paint.push({ t: 'rect', x: c.x - 43, y: trail(k) - 32, w: 86, h: 64 })
    })
    if (f > columns[2].at) s.cam.d = dive(f - columns[2].at - 1)
    water()
    yield shot(s)
  }
  s.sprites = []
  yield* end(s, -16)
}

/** Grotte, moins fort : une Ball tombe du haut en grossissant, puis un demi-cercle se referme par le bas. */
export function* trainerCaveLow(s: Scene): Film {
  yield shot(s)
  yield* flash(s, -16, 2)
  const fall = quad(0, 256, 2, 12)
  const grow = quad(0.1, 2, 0, 12)
  const turn = lin(0, 0xffff, 12)
  const ball = sprite('small', 128, -32, { sx: 0.1, sy: 0.1 })
  s.sprites = [ball]
  yield shot(s)
  for (let k = 0; k <= 12; k++) {
    ball.y = -32 + fall(k)
    ball.sx = ball.sy = grow(k)
    ball.rot = turn(k) & 0xffff
    if (k === 12) s.sprites = []
    yield shot(s)
  }
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 1000, 10, 8)
  const radius = circleRadius(512, 8)
  s.mask = { t: 'circle', r: radius(0), cy: 288 }
  yield shot(s)
  for (let k = 0; k <= 7; k++) {
    s.cam.d = dive(k)
    s.mask = { t: 'circle', r: radius(k + 1), cy: 288 }
    yield shot(s)
  }
  yield* end(s, -16)
}

/** Grotte, plus fort : trois Balls tombent, puis 48 carrés noirs remplissent l'écran par le bas. */
export function* trainerCaveHigh(s: Scene, columns: number[]): Film {
  yield shot(s)
  yield* flash(s, 16, 2)
  const fall = lin(-32, 224, 5)
  const balls = [{ x: 128, at: 0, way: 1 }, { x: 208, at: 1, way: -1 }, { x: 48, at: 4, way: 1 }]
  const shown: Sprite[] = []
  for (let f = 0; f <= balls[2].at + 5; f++) {
    balls.forEach((b, i) => {
      const k = f - b.at
      if (k < 0) return
      if (k === 0) s.sprites.push((shown[i] = sprite('small', b.x, -32)))
      shown[i].y = fall(k)
      shown[i].rot = (b.way * lin(0, 0xffff, 5)(k)) & 0xffff
    })
    yield shot(s)
  }
  s.sprites = []
  const d0 = s.cam.d
  const dive = quad(d0, d0 - 1000, 10, 64)
  yield shot(s)
  yield shot(s)
  // un carré par image, posé à l'image suivante
  for (let f = 0; f <= 48; f++) {
    if (f > 0) {
      const i = f - 1
      s.paint.push({ t: 'rect', x: columns[i % 8] * 32, y: 160 - Math.floor(i / 8) * 32, w: 32, h: 32 })
    }
    s.cam.d = dive(f)
    yield shot(s)
  }
  yield* end(s, -16)
}
