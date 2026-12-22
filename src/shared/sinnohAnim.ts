// Ce qui bouge dans le décor de Sinnoh : des vignettes de 16x16 posées par-dessus l'image fixe.

/** Une animation : [état montré, durée en trentièmes de seconde], en boucle. */
export type AnimSteps = [state: number, ticks: number][]

export const ANIM_CELL = 16
export const ANIM_COLUMNS = 64 // largeur de la planche, en vignettes
export const ANIM_FIELDS = 5 // par vignette : x, y (pixels depuis le coin de la carte), devant (0/1), animation, 1re image

export interface SinnohAnim {
  groups: AnimSteps[]
  cells: number[] // ANIM_FIELDS nombres par vignette posée
  pngBase64: string // planche : l'état s d'une vignette est l'image « 1re image + s »
}

export const animPeriod = (steps: AnimSteps): number => steps.reduce((n, [, t]) => n + t, 0)

/** État montré au temps donné (en millisecondes), le même pour toutes les cartes. */
export function animState(steps: AnimSteps, ms: number): number {
  let t = Math.floor((ms * 30) / 1000) % animPeriod(steps)
  for (const [state, ticks] of steps) {
    if (t < ticks) return state
    t -= ticks
  }
  return steps[0][0]
}
