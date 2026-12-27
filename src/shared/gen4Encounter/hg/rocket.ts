// HeartGold : entrées en combat de la Team Rocket (39 = sbire, 40 à 44 = les cadres et le chef).
import { grunt } from '../special'
import { end, flashLevels, lin, quad, shot, sprite, type Film } from '../tasks'
import type { EncounterTables, HgTables, Scene, Sprite } from '../types'

/** Demi-hauteurs de l'ouverture du grand fond, étape par étape (0 à 96). */
const opening = quad(0, 96, 4, 4)
export const ROCKET_OPENINGS = [1, 2, 3].map((k) => Math.floor(opening(k)))

// Un fond de la console fait 256 de large et se répète : copies côte à côte jusqu'aux bords de la fenêtre.
const layer = (img: string, scroll: number, more: Partial<Sprite> = {}): Sprite[] =>
  [-2, -1, 0, 1, 2, 3].map((k) => sprite(img, 128 - (scroll % 256) + 256 * k, 96, more))
/** Couleur de fond qui reste quand le terrain est éteint. */
const backdrop = (): Sprite[] => [-192, 0, 192].flatMap((dy) => layer('gray', 0).map((p) => ({ ...p, y: p.y + dy })))

/** Position en 4096e de point : deux tiers du chemin restant à chaque image. */
const glide = (x: number): number => x + Math.trunc(((128 * 4096 - x) * 2) / 3)

function* boss(s: Scene): Film {
  const flash = flashLevels(16, 1)
  let tick = 0
  // une image : l'éclair du début court en même temps que le reste
  function* show(sprites: Sprite[], bright = 0, nameX: number | null = null): Film {
    s.sprites = sprites
    s.bright = tick < flash.length ? flash[tick] : bright
    s.name = nameX === null || nameX <= 0 ? null : { x: nameX, y: 160 }
    tick++
    yield shot(s)
  }
  yield* show([])
  let scroll = 0
  const streaks = (): Sprite[] => layer('streaks', scroll, { alpha: 12 / 16 })
  for (let i = 0; i < 12; i++) {
    scroll += 24
    yield* show(streaks())
  }
  for (let k = 0; k <= 4; k++) {
    scroll += 24
    const v = Math.floor(opening(k))
    if (k === 4) yield* show(layer('back', 0))
    else yield* show([...streaks(), ...(v ? layer(`open${v}`, 0) : [])])
  }
  for (let i = 0; i < 13; i++) yield* show(layer('back', 0))
  // le portrait arrive de la droite, sa bande se fond sur le grand fond
  let x = 320 * 4096
  let alpha = 0
  const face = (): Sprite => sprite('face', x / 4096, 128)
  const nameX = (): number => (x >> 12) + 8
  for (;;) {
    let full = false
    if (alpha <= 16) {
      alpha += 4
      if (alpha > 16) (alpha = 16), (full = true)
    }
    x = glide(x)
    let flashed = false
    if (x >> 12 <= 130) {
      x = 128 * 4096
      flashed = full
    }
    const band = layer('band', 0, { alpha: alpha / 16 })
    const under = flashed ? backdrop() : []
    yield* show([...under, ...layer('back', 0), ...band, face()], flashed ? 16 : 0, alpha > 4 ? nameX() : null)
    if (flashed) break
  }
  const still = (): Sprite[] => [...backdrop(), ...layer('back', 0), ...layer('band', 0), face()]
  for (let k = 1; k <= 8; k++) yield* show(still(), 16 - 2 * k, nameX())
  for (let i = 0; i < 15; i++) yield* show(still(), 0, nameX())
  const bare = (): Sprite[] => [...backdrop(), ...layer('band', 0), face()]
  yield* show(bare(), 0, nameX())
  // le portrait repart vers la gauche (petit recul d'abord) ; la position affichée a une image de retard
  const out = quad(x / 4096, -96, 2, 8)
  let next = x / 4096
  for (let k = 0; k <= 8; k++) {
    x = Math.round(next * 4096)
    next = out(k)
    yield* show(bare(), 0, nameX())
  }
  for (let k = 1; k <= 4; k++) yield* show(bare(), lin(0, 16, 4)(k), nameX())
  s.name = null
  yield* end(s, 16)
}

export function* rocketHg(s: Scene, effect: number, tables: HgTables): Film {
  // le sbire : le jet de logos a les mêmes réglages que celui des sbires de Platine
  if (effect === 39) yield* grunt(s, tables.balls as EncounterTables['balls'])
  else yield* boss(s)
}
