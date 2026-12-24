// {#Ball}s de Fargas et {#Ball} Compét' (4e génération). Contrairement aux autres, elles changent le taux de capture
// de l'espèce (borné à 255), pas le multiplicateur de la {#Ball}. Pas encore branché au combat.
import { DS_ITEM_BASE } from './sinnohItems'

const key = (ds: number): string => `item:${DS_ITEM_BASE + ds}`
export const FAST = key(492)
export const LEVEL = key(493)
export const LURE = key(494)
export const HEAVY = key(495)
export const LOVE = key(496)
export const FRIEND = key(497)
export const MOON = key(498)
export const SPORT = key(499)

/** Clé du Sac -> numéro d'objet (nom et icône). */
export const JOHTO_BALLS: Record<string, number> = Object.fromEntries([FAST, LEVEL, LURE, HEAVY, LOVE, FRIEND, MOON, SPORT].map((k, i) => [k, DS_ITEM_BASE + 492 + i]))

/** Amitié d'un monstre capturé avec la Copain {#Ball}. */
export const FRIEND_BALL_HAPPINESS = 200

// lignées des deux Nidoran, Mélofée, Rondoudou et Skitty (numéros nationaux)
const MOON_SPECIES = new Set([29, 30, 31, 32, 33, 34, 35, 36, 39, 40, 173, 174, 300, 301])

export interface KurtBallContext {
  fishing: boolean // rencontre à la canne
  level: number // monstre du joueur
  species: number // son numéro national
  gender: string // son sexe ('M', 'F' ou 'N')
}

export interface KurtBallTarget {
  rate: number // taux de capture de l'espèce
  level: number
  species: number
  gender: string
  baseSpeed: number
  weight: number // en dixièmes de kilo
}

/** Taux de capture et multiplicateur avec une de ces {#Ball}s ; undefined = pas l'une d'elles. */
export function kurtBonus(ball: string, c: KurtBallContext, t: KurtBallTarget): { rate: number; mult: number } | undefined {
  if (!(ball in JOHTO_BALLS)) return undefined
  let rate = t.rate
  if (ball === FAST && t.baseSpeed >= 100) rate *= 4
  if (ball === LEVEL && c.level > t.level) rate *= Math.floor(c.level / 2) <= t.level ? 2 : Math.floor(c.level / 4) <= t.level ? 4 : 8
  if (ball === LURE && c.fishing) rate *= 3
  if (ball === HEAVY) rate += t.weight >= 4096 ? 40 : t.weight >= 3072 ? 30 : t.weight >= 2048 ? 20 : -20
  if (ball === LOVE && c.species === t.species && c.gender !== t.gender) rate *= 8
  if (ball === MOON && MOON_SPECIES.has(t.species)) rate *= 4
  return { rate: rate > 255 ? 255 : rate < 0 ? 1 : rate, mult: ball === SPORT ? 1.5 : 1 }
}
