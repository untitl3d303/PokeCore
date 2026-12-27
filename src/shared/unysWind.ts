// Vent de la 6e arène : à découvert, le temps passe ; au bout du compte, les ventilateurs emportent le joueur vers le bas.
export interface UnysWind {
  width: number
  start: number[] // cases qui mettent les ventilateurs en route
  open: number[] // cases à découvert
  gusts: Record<number, number> // case -> script qui emporte (absent : on tient bon)
  cannon: Record<number, number> // case du canon -> script
}

const LIMIT = 4000 // 120 images à 30 par seconde
const PAUSE = 1500 // au plus, entre deux pas : un combat ou un menu ne compte pas

const runs = new WeakMap<UnysWind, { on: boolean; spent: number; last: number | null; safe: boolean }>()

/** Force des ventilateurs : 1 passé la moitié du délai (les traînées arrivent). */
export const unysWindStage = (wind: UnysWind): number => ((runs.get(wind)?.spent ?? 0) >= LIMIT / 2 ? 1 : 0)

/**
 * Adresse du script à lancer, ou null. `now` en millisecondes. Appelé à chaque pas, et aussi à l'arrêt (`still`) : le
 * temps compte même sans bouger ; le canon, lui, ne part qu'en y marchant.
 */
export function unysGust(wind: UnysWind | undefined, x: number, y: number, now = Date.now(), still = false): number | null {
  if (!wind) return null
  const at = y * wind.width + x
  let run = runs.get(wind)
  if (!run) runs.set(wind, (run = { on: false, spent: 0, last: null, safe: false }))
  if (wind.cannon[at]) return still ? null : wind.cannon[at]
  if (wind.start.includes(at)) run.on = true
  if (run.last !== null) run.spent += Math.min(PAUSE, now - run.last)
  const safe = run.safe // la rafale est passée pendant qu'on attendait derrière un pare-vent
  run.last = run.on && wind.open.includes(at) ? now : null
  run.safe = run.last !== null && !wind.gusts[at]
  if (run.spent < LIMIT || (run.last === null && !safe)) return null
  run.spent = 0
  if (safe) return null
  run.last = null
  return wind.gusts[at] ?? null
}
