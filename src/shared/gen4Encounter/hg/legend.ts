// HeartGold : légendaires (34), Ho-Oh et Lugia (35, 36), Kimono Girls (45), Red (46).
import { mythical } from '../legend'
import { end, flash, lin, quad, shot, sprite, type Film } from '../tasks'
import type { EncounterTables, HgTables, Scene, Sprite } from '../types'

/** Réglages de Ho-Oh ou de Lugia, lus dans le code. */
export interface BirdTable {
  steps: number // ouverture du champ
  wait: number
  diveSteps: number
  fade: number
  fov: number
  distance: number
  speed: number
  blur: [number, number]
}

function* bird(s: Scene, p: BirdTable): Film {
  yield shot(s)
  yield* flash(s, 16, 1)
  s.blur = { a: p.blur[0], b: p.blur[1] }
  const open = lin(s.cam.fov, s.cam.fov + p.fov, p.steps)
  yield shot(s)
  for (let k = 0; k <= p.steps; k++) {
    s.cam.fov = open(k)
    yield shot(s)
  }
  for (let i = 0; i <= p.wait; i++) yield shot(s)
  const dive = quad(s.cam.d, s.cam.d + p.distance, p.speed, p.diveSteps)
  for (let k = 0; k <= p.diveSteps; k++) {
    s.cam.d = dive(k)
    yield shot(s)
  }
  yield shot(s)
  for (let k = 1; k <= p.fade; k++) {
    s.bright = k === p.fade ? 16 : (k * Math.trunc((16 * 128) / p.fade)) >> 7
    yield shot(s)
  }
  yield* end(s, 16)
}

/** Deux portes (l'image et son reflet) se ferment, le terrain s'éteint derrière elles, puis elles se rouvrent. */
function* kimono(s: Scene): Film {
  yield shot(s)
  yield* flash(s, -16, 2)
  s.bright = 0
  // v = écartement : 128 portes hors de l'écran, 0 portes jointes
  const doors = (v: number): Sprite[] => [
    sprite('doorLeft', 64 - v, 96, { edge: 'left' }),
    sprite('doorRight', 192 + v, 96, { edge: 'right' })
  ]
  const close = quad(128, 0, 5, 18)
  s.sprites = doors(128)
  yield shot(s)
  for (let k = 0; k <= 18; k++) {
    s.sprites = doors(Math.floor(close(k)))
    yield shot(s)
  }
  s.sprites = doors(0)
  for (let i = 0; i < 6; i++) yield shot(s)
  s.paint = [{ t: 'rect', x: 0, y: 0, w: 256, h: 192 }]
  yield shot(s)
  yield shot(s)
  const open = quad(0, 128, 5, 18)
  for (let k = 0; k <= 18; k++) {
    s.sprites = doors(Math.floor(open(k)))
    yield shot(s)
  }
  s.sprites = []
  yield* end(s, -16)
}

/** Ordre des 48 carrés : mélange tiré au hasard comme sur la console (ici toujours le même tirage). */
function shuffled(n: number): number[] {
  let seed = 0x1234
  const random = (): number => (seed = (Math.imul(seed, 0x41c64e6d) + 0x6073) >>> 0) >>> 16
  const order = Array.from({ length: n }, (_, i) => i)
  for (let i = 0; i < n - 1; i++) {
    const j = random() % n
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** Red : la grande {#Ball} au centre, deux éclairs noirs, puis l'écran se couvre carré par carré. */
function* red(s: Scene): Film {
  s.sprites = [sprite('red', 128, 96)]
  yield shot(s)
  yield* flash(s, -16, 2)
  s.bright = 0
  yield shot(s)
  yield shot(s)
  for (const n of shuffled(48)) {
    const col = n % 8
    const edge = col === 0 ? 'left' : col === 7 ? 'right' : undefined
    s.sprites.push(sprite('square', col * 32 + 16, Math.floor(n / 8) * 32 + 16, edge ? { edge } : {}))
    yield shot(s)
  }
  yield shot(s)
  yield* end(s, -16)
}

export function* legendHg(s: Scene, effect: number, tables: HgTables): Film {
  if (effect === 34) yield* mythical(s, tables.camera as EncounterTables['camera'])
  else if (effect === 45) yield* kimono(s)
  else if (effect === 46) yield* red(s)
  else yield* bird(s, (tables.birds as BirdTable[])[effect - 35])
}
