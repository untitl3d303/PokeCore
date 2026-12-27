// Les tâches de calcul du jeu (interpolations, éclairs) et la scène qu'un effet modifie image par image.
import { FIELD_CAM, type Scene, type Sprite } from './types'

/** Valeur à l'étape k (0 à n) d'un départ vers une arrivée, à vitesse constante (arrondie vers zéro). */
export const lin = (from: number, to: number, n: number) => (k: number): number => from + Math.trunc(((to - from) * Math.min(k, n)) / n)

/** Même chose avec un élan de départ `speed` par étape et une accélération constante. */
export const quad = (from: number, to: number, speed: number, n: number) => {
  const acc = (2 * (to - from - speed * n)) / (n * n)
  return (k: number): number => {
    const t = Math.min(k, n)
    return from + speed * t + (acc * t * t) / 2
  }
}

export const newScene = (): Scene => ({
  cam: { ...FIELD_CAM }, bright: 0, dim: 0, slice: null, shake: null, blur: null, mask: null,
  paint: [], sprites: [], banner: null, name: null, emit: null, particles: false, particlesBehind: false
})

export const sprite = (img: string, x: number, y: number, more: Partial<Sprite> = {}): Sprite => ({
  img, x, y, sx: 1, sy: 1, rot: 0, alpha: 1, mosaic: 0, dim: 0, ...more
})

/** Copie figée de la scène : une image de l'effet. */
export const shot = (s: Scene): Scene => {
  const out: Scene = { ...s, cam: { ...s.cam }, paint: [...s.paint], sprites: s.sprites.map((p) => ({ ...p })), banner: s.banner && { ...s.banner } }
  s.emit = null
  return out
}

export type Film = Generator<Scene, void, void>

/** Niveaux d'un ou plusieurs éclairs, vers le blanc (16) ou le noir (-16). */
export function flashLevels(to: number, times: number): number[] {
  const up = lin(0, to, 3)
  const down = lin(to, 0, 3)
  const one = [0, up(0), up(1), up(2), up(3), up(3), down(0), down(1), down(2), down(3)]
  return [0, ...Array.from({ length: times }, () => one).flat(), 0]
}

export function* flash(s: Scene, to: number, times: number): Film {
  for (const level of flashLevels(to, times)) {
    s.bright = level
    yield shot(s)
  }
}

/** Fin d'un effet : l'écran reste noir ou blanc. */
export function* end(s: Scene, to: 16 | -16): Film {
  s.bright = to
  yield shot(s)
}
