// Règles d'XP de la coop (logique pure) : bonus de proximité puis niveau maximum.
import { boostedXp, type ProximityBonus } from './proximity'
import { cappedXpGain } from './levelCap'

export interface XpPolicy {
  levelCap: number | null // null = pas de plafond
  bonus: ProximityBonus | null // null = pas de bonus (solo)
}

export const NO_XP_POLICY: XpPolicy = { levelCap: null, bonus: null }

// XP réellement donnée : bonus de proximité, puis plafond (le monstre peut atteindre le niveau max, pas le dépasser).
// expAtCap = expérience totale du niveau maximum (courbe du monstre).
export function applyXpPolicy(level: number, exp: number, gain: number, policy: XpPolicy, expAtCap: number): number {
  const boosted = policy.bonus ? boostedXp(gain, policy.bonus) : gain
  if (policy.levelCap === null) return boosted
  return cappedXpGain(level, policy.levelCap, boosted, expAtCap - exp)
}
