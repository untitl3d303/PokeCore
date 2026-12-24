// Croque-Baies : les effets à l'image (chute des baies et du couvercle, secousses, étincelles, impacts), pilotés par la partie.
import type { CrushTick } from '@shared/coop/berryCrushNet'
import type { CrushRules, CrushSounds } from '@shared/berryCrushTypes'
import { PLAYER_POS, type CrushRes, type CrushScene, type Icon } from './berryCrushDraw'

export const LID_UP = -104
const BERRY_FRAMES = 40

export interface Anim {
  t: number // images de l'intro
  intro: boolean
  depth: number
  vib: number
  shake: number[] // secousses à jouer
  impacts: CrushScene['impacts']
  sparks: { x: number; y: number; vx: number; vy: number; frame: number; big: boolean }[]
  berries: CrushScene['berries']
  n: number
}

export const newAnim = (n: number): Anim => ({ t: 0, intro: true, depth: LID_UP, vib: 0, shake: [], impacts: [], sparks: [], berries: [], n })

// Une image de l'intro : les baies tombent une à une, puis le couvercle descend et secoue. Renvoie les sons à jouer.
export function stepIntro(an: Anim, res: CrushRes, icons: (Icon | undefined)[], se: CrushSounds): number[] {
  const sounds: number[] = []
  const seats = PLAYER_POS[an.n - 2].map((p) => res.a.seats[p])
  const fallEnd = an.n * BERRY_FRAMES
  const t = an.t++
  an.berries = []
  if (t < fallEnd) {
    const i = Math.floor(t / BERRY_FRAMES)
    const k = (t % BERRY_FRAMES) / BERRY_FRAMES
    if (t % BERRY_FRAMES === 0) sounds.push(se.ball)
    const p = seats[i]
    const x = 120 + p.berryX + (p.berryDest - p.berryX) * k // arrive au-dessus du broyeur
    an.berries = [{ icon: icons[i], x: Math.round(x), y: Math.round(-16 + 128 * k * k) }]
    return sounds
  }
  if (t === fallEnd) sounds.push(se.fall)
  if (an.depth < 0) {
    an.depth = Math.min(0, an.depth + 4)
    if (an.depth === 0) {
      sounds.push(se.crunch)
      an.shake = res.a.rules.intro.slice().reverse().flatMap((s) => s.slice(1, 1 + s[0]))
    }
    return sounds
  }
  if (an.shake.length) an.vib = an.shake.shift()!
  else {
    an.vib = 0
    an.intro = false
  }
  return sounds
}

// Une image de jeu : nouvelles de la partie (coups), effets qui avancent.
export function stepPlay(an: Anim, res: CrushRes, rules: CrushRules, tick: CrushTick, hits: number, sync: boolean, se: CrushSounds): number[] {
  const sounds: number[] = []
  an.depth = tick.depth
  an.impacts = an.impacts.map((i) => ({ ...i, frame: i.frame + 1 })).filter((i) => i.frame < 12)
  if (hits) {
    let count = 0
    for (let i = 0; i < an.n; i++)
      if (hits & (1 << i)) {
        count++
        an.impacts = [...an.impacts.filter((x) => x.seat !== i), { seat: i, frame: 0, big: sync }]
      }
    sounds.push(count > 1 ? se.hits : se.hit)
    const shake = rules.shake[Math.min(rules.shake.length, count) - 1]
    an.shake = shake.slice(1, 1 + shake[0])
    for (let k = 0; k < tick.sparkle * 2 + 3 && an.sparks.length < 11; k++) {
      const side = k % 2 ? 1 : -1
      const spread = side * Math.ceil(k / 2) * 8
      an.sparks.push({ x: 120 + spread, y: 136 - Math.ceil(k / 2) * 3, vx: spread / 24, vy: -2.5 + (k % 3) * 0.3, frame: 0, big: tick.big })
    }
  }
  an.vib = an.shake.length ? an.shake.shift()! : 0
  an.sparks = an.sparks.map((s) => ({ ...s, x: s.x + s.vx, y: s.y + s.vy, vy: s.vy + 0.125, frame: s.frame + 1 })).filter((s) => s.y < 168)
  return sounds
}

export const sceneOf = (an: Anim, names: string[], me: number, timer: number | null, flash: CrushScene['flash'] = null): CrushScene => ({
  names,
  me,
  depth: an.depth,
  vib: an.vib,
  impacts: an.impacts,
  sparks: an.sparks.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), frame: s.frame, big: s.big })),
  berries: an.berries,
  timer,
  flash
})

export const bareScene = (): CrushScene => ({ names: [], me: -1, depth: LID_UP, vib: 0, impacts: [], sparks: [], berries: [], timer: null, flash: null })
