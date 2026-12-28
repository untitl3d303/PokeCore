// Souterrain de Platine : un « bloc » de sa matrice (32 x 32 cases) = une carte virtuelle, reliée à ses voisines.
import type { SaveLocation } from './mon'

export const UNDER_ZONE = 2 // en-tête de zone du Souterrain (supposé : ordre de la décompilation)
export const UNDER_BASE = 0xe000 // zones virtuelles : UNDER_BASE + bz * 64 + bx
export const UNDER_KIT_GROUP = -1 // « téléportation » rendue par le Sac : c'est la trousse, l'écran s'en occupe
export const EXPLORER_KIT_DS = 428

export const isUnderZone = (zone: number): boolean => zone >= UNDER_BASE && zone < UNDER_BASE + 64 * 64
export const underZone = (bx: number, bz: number): number => UNDER_BASE + bz * 64 + bx
export const underBlockOf = (zone: number): { x: number; z: number } => ({ x: (zone - UNDER_BASE) & 63, z: (zone - UNDER_BASE) >> 6 })

export interface UnderSave {
  back?: SaveLocation // case d'où l'on est descendu
  met?: number[] // amis déjà salués depuis cette descente
  talks?: number // compteur de la Tour Perdue (Spiritomb)
  walls?: Record<number, number[]> // points à fouiller restants par bloc (cases x + 32 y), depuis cette descente
  mined?: boolean // au moins une fouille faite
  plates?: number[] // plaques déjà sorties
  spheres?: [number, number][] // poche des sphères : [numéro, taille]
  buried?: { zone: number; cell: number; id: number; size: number; day: number }[] // sphères enterrées
  traps?: Record<number, [number, number][]> // pièges du jeu par bloc : [case, numéro]
  roark?: boolean // Pierrick a dit bonjour
}

/** Arrivée sous la case (gx, gz) de la carte du monde (formule supposée : décompilation) ; null hors de la grille. */
export function underArrival(gx: number, gz: number): { bx: number; bz: number; x: number; z: number } | null {
  const mx = Math.floor(gx / 32) - 1
  const mz = Math.floor(gz / 32) - 6
  if (mx < 0 || mz < 0) return null
  return { bx: Math.floor(mx / 2) + 1, bz: Math.floor(mz / 2) + 3, x: mx % 2 === 0 ? 8 : 23, z: mz % 2 === 0 ? 8 : 23 }
}

/**
 * SEUL endroit qui décide si saluer quelqu'un compte pour Spiritomb. Règle de la console : une fois par personne
 * et par descente. Ce que le joueur décidera pour jouer seul se branche ici.
 */
export function greetingCounts(state: UnderSave, friend: number): boolean {
  return !(state.met ?? []).includes(friend)
}

export function greet(state: UnderSave, friend: number): boolean {
  if (!greetingCounts(state, friend)) return false
  state.met = [...(state.met ?? []), friend]
  state.talks = Math.min(0xffff, (state.talks ?? 0) + 1)
  return true
}

/** Numéro d'un ami d'après son nom (les opérations de scénario ne passent que des nombres). */
export const friendNumber = (name: string): number => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

export const encodeSpot = (zone: number, x: number, y: number): number => zone * 1e6 + x * 1000 + y
export const decodeSpot = (r: number): { zone: number; x: number; y: number } => ({ zone: Math.floor(r / 1e6), x: Math.floor(r / 1000) % 1000, y: r % 1000 })
