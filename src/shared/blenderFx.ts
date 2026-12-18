// Mixeur à baies : sprites animés (baies lancées, notes, étincelles, compte à rebours, « Go ! »), une image à la fois, 60 par seconde.
// Mouvements et durées : comportement du jeu. Le hasard est injecté (`rnd` : entier de 0 à 65535).
export const ARROW_POS = [[72, 32], [168, 32], [72, 128], [168, 128]] as const // centre de la flèche de chaque côté
export const ARROW_QUADRANT = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const
// Départ des baies lancées : x, y, rebond, vitesse en x, vitesse en y
export const BERRY_THROW = [[-10, 20, 10, 2, 1], [250, 20, 10, -2, 1], [-10, 140, 10, 2, -1], [250, 140, 10, -2, -1]] as const
// Images de chaque série (tuile de départ, durée en images), comme les séquences d'animation du jeu
export const SPARK_FRAMES: [number, number][] = [[0, 3], [1, 4], [3, 5], [1, 4], [0, 3]]
export const BEST_FRAMES: [number, number][] = [[8, 4], [12, 4], [8, 4], [12, 4], [8, 4]]
export const ARROW_FLASH: [number, number][] = [[48, 2], [32, 5], [48, 3], [16, 5]]
export const COUNT_TILES = [32, 16, 0] // « 3 », « 2 », « 1 »

export type Fx =
  | { kind: 'berry'; slot: number; item: number; tx: number; x: number; y: number; bounce: number; up: number; bounces: number; xs: number; ys: number }
  | { kind: 'score'; score: 'best' | 'good' | 'miss'; x: number; y: number; t: number }
  | { kind: 'spark'; x: number; y: number; vx: number; vy: number; px: number; py: number; t: number }
  | { kind: 'count'; n: number; state: number; y: number; delay: number }
  | { kind: 'go'; state: number; y: number; delay: number }

const trunc = Math.trunc
export const sine = (i: number): number => trunc(256 * Math.sin((2 * Math.PI * i) / 256)) // table du jeu : 256 pour 1

export function fxFrameTile(frames: [number, number][], t: number): number | null {
  let k = t
  for (const [tile, len] of frames) {
    if (k < len) return tile
    k -= len
  }
  return null // séquence terminée
}
const fxLength = (frames: [number, number][]): number => frames.reduce((s, f) => s + f[1], 0)

export function throwBerry(slot: number, item: number): Fx {
  const [x, y, bounce, xs, ys] = BERRY_THROW[slot]
  return { kind: 'berry', slot, item, tx: y, x, y, bounce, up: 10, bounces: 0, xs, ys }
}

export function addSparks(fx: Fx[], arrowPos: number, rnd: () => number): void {
  const n = (rnd() % 2) + 1
  for (let i = 0; i < n; i++) {
    const r = (arrowPos + (rnd() % 20)) & 0xffff
    const x = trunc(sine((r & 0xff) + 64) / 4)
    const y = trunc(sine(r & 0xff) / 4)
    fx.push({ kind: 'spark', x: x + 120, y: y + 80, vx: 16 - (rnd() % 32), vy: 16 - (rnd() % 32), px: 0, py: 0, t: 0 })
  }
}

// Avance tous les sprites d'une image ; rend les événements sonores (« tray » : rebond de la baie, « bounce », « pin »)
export function stepFx(fx: Fx[]): string[] {
  const events: string[] = []
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]
    let dead = false
    if (f.kind === 'berry') {
      f.x += f.xs
      f.y = f.y - f.up + f.ys
      f.tx += f.ys
      f.up--
      if (f.tx < f.y) {
        f.bounce--
        f.up = f.bounce
        if (++f.bounces > 3) dead = true
        else events.push('tray')
      }
    } else if (f.kind === 'score') {
      f.t++
      dead = f.t >= (f.score === 'best' ? fxLength(BEST_FRAMES) : 20)
    } else if (f.kind === 'spark') {
      f.t++
      f.px += f.vx
      f.py += f.vy
      dead = f.t >= fxLength(SPARK_FRAMES)
    } else if (f.kind === 'count') {
      if (f.state === 0) {
        f.y += 8
        if (f.y > 88) {
          f.y = 88
          f.state = 1
          events.push('bounce')
        }
      } else if (f.state === 1) {
        if (++f.delay > 20) (f.state = 2), (f.delay = 0)
      } else {
        f.y += 4
        if (f.y > 176) {
          if (++f.n === 3) {
            fx.splice(i, 1)
            fx.push({ kind: 'go', state: 0, y: 0, delay: 0 })
            continue
          }
          f.state = 0
          f.y = -16
        }
      }
    } else if (f.kind === 'go') {
      if (f.state === 0) {
        f.y += 8
        if (f.y > 92) (f.y = 92), (f.state = 1), events.push('pin')
      } else if (f.state === 1) {
        if (++f.delay > 20) f.state = 2
      } else {
        f.y += 4
        if (f.y > 176) (events.push('go-end'), (dead = true))
      }
    }
    if (dead) fx.splice(i, 1)
  }
  return events
}

// Position affichée (centre) d'un sprite
export function fxPos(f: Fx): [number, number] {
  if (f.kind === 'berry') return [f.x, f.y]
  if (f.kind === 'score') return [f.x, f.y - (f.score === 'best' ? Math.min(12, f.t * 2) : trunc(f.t / 3))]
  if (f.kind === 'spark') return [f.x + trunc(f.px / 8), f.y + trunc(f.py / 8)]
  if (f.kind === 'count') return [120, -16 + f.y]
  return [120, -20 + f.y]
}
