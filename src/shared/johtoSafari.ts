// Parc Safari de Johto : règles pures (état gardé dans la partie, zones, rencontres, capture et fuite comme la DS).
import type { Rng } from './catch'

export const JOHTO_BALLS = 30
export const JOHTO_AREAS = 12
export const AREA_DESERT = 11
export const CHALLENGE_SPECIES: readonly number[] = [74, 27] // les deux prises demandées par Baoba (numéros nationaux)
export const CALL_PLAY_SECONDS = 3 * 3600 // temps de jeu avant l'appel de la seconde épreuve
/** Zone 357 : le Parc lui-même. Ses cartes commencent au bloc (1,1) de sa matrice : 3 colonnes, 2 rangées. */
export const SAFARI_ZONE = 357
export const SAFARI_GATE = 173

/** Seul champ ajouté à la sauvegarde ; absent = jamais venu au Parc. */
export interface JohtoSafariSave {
  areas: number[] // six zones posées, rangée du haut puis rangée du bas
  balls?: number // présent = au Parc
  caught?: string[] // prises faites dans le Parc (uid), pour les défis
  mark?: number // temps de jeu (s) à la dernière étape des défis
  level?: number // objets débloqués (0 à 4)
  blocks?: import('./johtoBlocks').PlacedBlock[][] // Blocs posés, par zone posée (6)
  points?: number[] // jours accumulés, par numéro de zone (12)
  day?: number // dernier jour réel compté
  news?: number[] // zones dont les rencontres ont changé, à annoncer
  call?: { line: number; level?: true; news?: number[] } // appel de Baoba à dire
}

/** Rang de la zone (0 à 5) sous la case (repère de la carte du Parc) ; l'entrée, en bas, compte comme la zone 0. */
export function areaSlot(x: number, y: number): number {
  const i = Math.floor(x / 32) + Math.floor(y / 32) * 3
  return x >= 0 && y >= 0 && x < 96 && i < 6 ? i : 0
}

export function swapAreas(areas: number[], i: number, j: number): number[] {
  const out = [...areas]
  if (i >= 0 && i < 6 && j >= 0 && j < 6) [out[i], out[j]] = [out[j], out[i]]
  return out
}

export const replaceArea = (areas: number[], slot: number, area: number): number[] =>
  slot >= 0 && slot < 6 && area >= 0 && area < JOHTO_AREAS ? areas.map((a, i) => (i === slot ? area : a)) : [...areas]

// Étages de prudence (capture) et de fuite : multiplicateur du rang 0 à 12, départ au rang 6.
const STAGES: readonly [number, number][] = [[10, 40], [10, 35], [10, 30], [10, 25], [10, 20], [10, 15], [10, 10], [15, 10], [20, 10], [25, 10], [30, 10], [35, 10], [40, 10]]
export const staged = (value: number, stage: number): number => Math.floor((STAGES[stage][0] * value) / STAGES[stage][1])

export interface JohtoFactors {
  catchStage: number
  fleeStage: number
}
export const newFactors = (): JohtoFactors => ({ catchStage: 6, fleeStage: 6 })

const roll = (rng: Rng, n: number): number => Math.floor(rng() * n)

/** Appât : fuit moins ; 9 fois sur 10 plus dur à capturer. Rend vrai pour « mange ! », faux pour « en train de manger ». */
export function johtoBait(f: JohtoFactors, rng: Rng): boolean {
  const hard = roll(rng, 10) !== 0
  f.fleeStage = Math.max(0, f.fleeStage - 1)
  if (hard) f.catchStage = Math.max(0, f.catchStage - 1)
  return hard
}

/** Boue : plus facile à capturer ; 9 fois sur 10 fuit plus. Rend vrai pour « se fâche », faux pour « hors de lui ». */
export function johtoMud(f: JohtoFactors, rng: Rng): boolean {
  const angry = roll(rng, 10) !== 0
  f.catchStage = Math.min(12, f.catchStage + 1)
  if (angry) f.fleeStage = Math.min(12, f.fleeStage + 1)
  return angry
}

/** Choix du monstre, fait avant l'action du joueur : vrai = il s'enfuit à la fin du tour. */
export const johtoFlees = (fleeRate: number, f: JohtoFactors, rng: Rng): boolean => roll(rng, 65536) % 255 <= staged(fleeRate, f.fleeStage)

// Racine entière (comme le coprocesseur de la DS).
const isqrt = (n: number): number => Math.floor(Math.sqrt(n))

/** Lancer d'une Safari Ball sur un monstre aux PV pleins : secousses (0 à 4) et capture. */
export function johtoThrow(catchRate: number, f: JohtoFactors, rng: Rng): { shakes: number; caught: boolean } {
  const base = Math.floor((staged(catchRate, f.catchStage) * 15) / 10) // Safari Ball : 15/10
  const value = Math.max(1, Math.floor(base / 3)) // PV pleins : un tiers
  if (value >= 255) return { shakes: 3, caught: true }
  const limit = Math.floor(0xffff0 / isqrt(isqrt(Math.floor(0xff0000 / value))))
  for (let i = 0; i < 4; i++) if (roll(rng, 65536) >= limit) return { shakes: Math.min(i, 3), caught: false }
  return { shakes: 3, caught: true }
}
