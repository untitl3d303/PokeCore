// Rencontres à Unys, à chaque pas (logique pure) : la chance part de 1 % et monte tant qu'on reste dans la même sorte
// d'herbe ou d'eau ; elle repart à zéro en changeant de sol et après un combat.
import { encTypeOf, type WildKind, type WildStepState } from './wild'

export interface UnysClimb {
  add: number // gain
  every: number // pas entre deux gains
  max: number // plafond, en %
  wait: number // pas du début, sans rencontre ni gain
}

/** Réglages de la zone ; absent = pas de rencontre sur ce sol. */
export interface UnysClimbs {
  land?: UnysClimb
  dark?: UnysClimb // herbe sombre
  water?: UnysClimb
}

/** Sorte de rencontre de la case, à côté de celles du moteur (1 terre, 2 eau). */
export const DARK_GRASS = 3
const KINDS: Record<number, keyof UnysClimbs> = { 1: 'land', 2: 'water', [DARK_GRASS]: 'dark' }

interface Climbing {
  kind?: keyof UnysClimbs
  chance: number
  steps: number
  count: number // pas depuis le dernier gain
}

const states = new WeakMap<WildStepState, Climbing>()
const fresh = (kind?: keyof UnysClimbs): Climbing => ({ kind, chance: 1, steps: 0, count: 0 })

/** Combat lancé ou nouvelle carte : tout repart de zéro. */
export const unysWildReset = (s: WildStepState): void => void states.delete(s)

/** Un pas. `mult` : effet de l'équipe (talent ou objet du premier). Rend la table à tirer si une rencontre part. */
export function unysWildStep(s: WildStepState, attr: number | undefined, climbs: UnysClimbs | undefined, mult: number, rand: (n: number) => number): { kind: WildKind; rate: number } | null {
  const kind = KINDS[encTypeOf(attr)]
  let c = states.get(s)
  if (!c || c.kind !== kind) states.set(s, (c = fresh(kind)))
  const rule = kind && climbs?.[kind]
  if (!rule) return null
  c.steps++
  if (c.steps <= rule.wait) return null
  if (++c.count >= rule.every) {
    c.count = 0
    c.chance = Math.min(rule.max, c.chance + rule.add)
  }
  const chance = Math.min(100, Math.floor(c.chance * mult))
  return rand(100) <= chance ? { kind: kind === 'water' ? 'water' : 'land', rate: chance } : null
}
