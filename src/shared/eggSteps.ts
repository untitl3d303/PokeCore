// Cycles d'éclosion : le compteur d'un oeuf baisse d'un cran (deux avec un talent chaud dans l'équipe) à la fin de
// chaque cycle de pas ; il éclot à la fin du cycle qui le trouve à 0. Cycle : 256 pas sur GBA, 255 à Sinnoh.
import { isDsRegion, type Region } from './game'

export const EGG_CYCLE_STEPS = 256
export const EGG_CYCLE_STEPS_SINNOH = 255

export const eggCycleLength = (region?: Region): number => (isDsRegion(region) ? EGG_CYCLE_STEPS_SINNOH : EGG_CYCLE_STEPS)

// `counter` : pas déjà faits dans le cycle en cours ; `perCycle` : crans retirés à chaque cycle.
export function stepsToHatch(cycles: number, counter: number, length: number, perCycle: number): number {
  const next = length - (counter % length)
  return next + length * Math.ceil(Math.max(0, cycles) / perCycle)
}
