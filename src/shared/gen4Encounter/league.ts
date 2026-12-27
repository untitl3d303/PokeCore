// Conseil 4 et Maîtresse : les deux dresseurs se font face sur fond assombri, avec particules.
import { end, flash, lin, quad, shot, sprite, type Film } from './tasks'
import { SHADE, vsFrames } from './leader'
import type { Scene, Sprite } from './types'

/** Images du bandeau animé : deux suites de poses (12 et 11), une pose par image. */
const bannerPose = (side: 0 | 1, age: number): string => `band${side ? 12 + (age % 11) : age % 12}`

export interface LeagueData {
  /** Images de jeu avant que les premières particules aient fini : le jeu attend leur disparition. */
  burst: number
  /** HeartGold seulement : bandeaux de 12 poses décalées. */
  bandShift?: number[][]
}

export function* league(s: Scene, facePan: number, { burst, bandShift }: LeagueData): Film {
  yield shot(s)
  yield shot(s)
  // la carte est photographiée au quart de sa lumière et ne bouge plus
  const levels: Scene[] = [...flash(s, 16, 1)]
  for (const [f, scene] of levels.entries()) {
    scene.dim = f >= 9 ? 3 / 4 : 0
    yield scene
  }
  s.bright = 0
  s.dim = 3 / 4
  yield shot(s)
  yield shot(s)
  yield shot(s)
  const heroIn = quad(-128, 56, 80, 6)
  const foeIn = quad(384, 200, -80, 6)
  const hero = sprite('hero', 0, 92, { dim: SHADE })
  const foe = sprite('face', 0, 92, { dim: SHADE })
  const left = sprite(bannerPose(0, 0), 0, 96, { edge: 'left' })
  const right = sprite(bannerPose(1, 0), 0, 96, { edge: 'right' })
  const anchor = [0, 0]
  const place = (hx: number, hy: number, fx: number, fy: number): void => {
    anchor[0] = hx + 16
    anchor[1] = fx - 16
    Object.assign(hero, { x: hx, y: hy })
    Object.assign(left, { x: anchor[0], y: hy + 4 })
    Object.assign(foe, { x: fx, y: fy })
    Object.assign(right, { x: anchor[1], y: fy + 4 })
  }
  place(heroIn(0), 92, foeIn(0), 92)
  s.sprites = [left, right, hero, foe]
  const vs = vsFrames(128, 96)
  let vsAge = 0
  let marks: Sprite[] = []
  const compose = (): void => {
    s.sprites = [left, right, hero, foe, ...marks]
  }
  yield shot(s)
  for (let k = 0; k <= 6; k++) {
    if (k === 2) {
      s.emit = { system: 0, emitters: 3 }
      s.particles = true
      s.name = { x: 168, y: 104 }
    }
    if (k > 2) marks = vs(vsAge++).sprites
    place(heroIn(k), 92, foeIn(k), 92)
    compose()
    yield shot(s)
  }
  // attente du sigle et des premières particules
  let waited = 4
  for (; vsAge <= 15; vsAge++, waited++) {
    marks = vs(vsAge).sprites
    compose()
    yield shot(s)
  }
  for (let i = burst - waited; i > 0; i--) yield shot(s)
  for (let k = 0; k <= 3; k++) {
    s.bright = lin(0, 16, 3)(k)
    if (k === 3) {
      hero.dim = foe.dim = 0
      s.particlesBehind = true
    }
    yield shot(s)
  }
  // le second jeu de particules part à l'image qui suit l'éclair
  s.emit = { system: 1, emitters: 4 }
  let age = 0
  const flow = (): void => {
    if (bandShift) {
      const i = age % bandShift[0].length
      const j = age % bandShift[1].length
      left.img = `band${i}`
      right.img = `band${12 + j}`
      left.x = anchor[0] + bandShift[0][i]
      right.x = anchor[1] + bandShift[1][j]
    } else {
      left.img = bannerPose(0, age)
      right.img = bannerPose(1, age)
    }
    age++
  }
  yield shot(s)
  for (let k = 0; k <= 6; k++) {
    s.bright = lin(16, 0, 6)(k)
    flow()
    yield shot(s)
  }
  for (let i = 0; i < 9; i++) {
    flow()
    yield shot(s)
  }
  // tremblement des deux visages, en sens opposés, qui s'accentue
  const push = quad(0, -2, 0, facePan)
  let last = 0
  for (let k = 0; k <= facePan; k++) {
    const sign = Math.floor((k + 1) / 2) % 2 ? -1 : 1
    const v = (last = push(k) * sign)
    place(56 + v, 92 + v, 200 - v, 92 - v)
    flow()
    yield shot(s)
  }
  s.name = null
  // sortie en diagonale et fondu au blanc (8 images)
  const out = quad(0, 192, 24, 16)
  for (let k = 0; k <= 8; k++) {
    s.bright = k * 2
    place(56 + last - out(k), 92 + last - out(k), 200 - last + out(k), 92 - last + out(k))
    flow()
    yield shot(s)
  }
  s.sprites = []
  s.particles = false
  yield* end(s, 16)
}
