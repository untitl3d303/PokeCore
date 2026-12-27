// Obéissance à Unys (5e génération) : un monstre reçu d'un autre Dresseur n'obéit sûrement que jusqu'à un niveau donné
// par les badges. Règle pure, hasard passé en paramètre ; branchement au combat : main/unysObey.
import type { StoredMon } from './mon'
import { SINNOH_BADGE } from './sinnohFlags'

const BADGES = 8

/** Niveau jusqu'auquel un monstre étranger obéit toujours ; null = sans limite (8 badges). */
export const unysObeyLevel = (badges: number): number | null => (badges >= BADGES ? null : (badges + 1) * 10)

export const unysBadges = (flags: number[]): number => Array.from({ length: BADGES }, (_, i) => SINNOH_BADGE + i).filter((f) => flags.includes(f)).length

/** Dresseur d'origine inconnu (vide) = monstre du joueur. */
export const fromOtherTrainer = (mon: Pick<StoredMon, 'originTrainer'>, trainerName: string): boolean =>
  mon.originTrainer !== '' && mon.originTrainer !== trainerName

/** obey : il fait ce qu'on demande ; ignore : il ne fait rien ; nap : il s'endort ; hurt : il se blesse tout seul. */
export type Obedience = 'obey' | 'ignore' | 'nap' | 'hurt'

export interface ObeyCase {
  level: number
  badges: number
  asleep: boolean
  canNap: boolean // faux : talent, brouhaha ou statut qui empêche de s'endormir
}

/** `roll(n)` : entier de 0 à n - 1. Trois tirages au plus, dans l'ordre du jeu. */
export function unysObedience(c: ObeyCase, roll: (n: number) => number): Obedience {
  const max = unysObeyLevel(c.badges)
  if (max === null || c.level <= max) return 'obey'
  if (roll(c.level + max + 1) < max) return 'obey'
  if (c.asleep) return 'ignore'
  const over = c.level - max
  const r = roll(256)
  if (r < over) return c.canNap ? 'nap' : 'ignore' // sieste empêchée : il ne fait rien
  return r - over < over ? 'hurt' : 'ignore'
}
