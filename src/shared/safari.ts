// Parc Safari (logique pure, vérifiée dans le code de la ROM FR ; le hasard est injecté pour les tests).
// Entrée (special 205, 0x80A1070) : 30 Safari Balls et 600 pas. Combat : BALL / APPÂT / PIERRE / FUITE.
import type { Rng } from './catch'
import { EM_SPECIAL_ONLY } from './specialMap'

export const SAFARI_BALLS = 30 // EnterSafariMode : strb #30 -> nombre de balles
export const SAFARI_STEPS = 600 // EnterSafariMode : 150 << 2 -> pas restants
export const SAFARI_FLAG = 0x800 // drapeau « mode Safari » (FlagSet 0x800 dans EnterSafariMode)
export const SAFARI_ENTER = 205
export const SAFARI_EXIT = 206
export const BOX_ROOM = 304 // vrai s'il reste une place dans les boîtes du PC
export const EM_BOX_ROOM = EM_SPECIAL_ONLY + 306 // Émeraude : place libre au PC (même rôle que Rouge Feu)
export const EM_FEEDER_FRONT = EM_SPECIAL_ONLY + 210 // GetPokeblockFeederInFront : mangeoire devant le joueur (VAR_RESULT = rang, 0xFFFF = aucune)
export const EM_FEEDER_PLACE = EM_SPECIAL_ONLY + 211 // OpenPokeblockCaseOnFeeder : bloc choisi et posé (0xFFFF = annulé)
export const SAFARI_FLAG_EM = 0x88c // FLAG_SYS_SAFARI_MODE d Émeraude (0x860 + 0x2C)

export interface SafariState {
  catchFactor: number // facteur de capture (0x7C de gBattleStruct)
  escapeFactor: number // facteur de fuite (0x7B)
  rock: number // compteur « en colère » (0x79)
  bait: number // compteur « mange » (0x7A)
}

// Début de combat (0x8012512) : taux de capture et taux de fuite Safari (octet 24 des stats de base) ramenés sur 20.
export function startFactors(catchRate: number, fleeRate: number): SafariState {
  return {
    catchFactor: Math.floor((catchRate * 100) / 1275),
    escapeFactor: Math.max(2, Math.floor((fleeRate * 100) / 1275)),
    rock: 0,
    bait: 0
  }
}

const roll = (rng: Rng, n: number): number => Math.floor(rng() * n)

// APPÂT (0x8016A90) : le monstre mange quelques tours, il fuit moins mais se capture moins bien.
export function throwBait(s: SafariState, rng: Rng): void {
  s.bait = Math.min(6, s.bait + roll(rng, 5) + 2)
  s.rock = 0
  s.catchFactor = Math.floor(s.catchFactor / 2)
  if (s.catchFactor <= 2) s.catchFactor = 3
}

// PIERRE (0x8016B30) : le monstre se fâche quelques tours, il se capture mieux mais fuit plus.
export function throwRock(s: SafariState, rng: Rng): void {
  s.rock = Math.min(6, s.rock + roll(rng, 5) + 2)
  s.bait = 0
  s.catchFactor = Math.min(20, s.catchFactor * 2)
}

// Choix du monstre (IA 0x80C942C), fait AVANT l'action du joueur : vrai = il s'enfuit à la fin du tour.
export function fleeRoll(s: SafariState, rng: Rng): boolean {
  let rate: number
  if (s.rock > 0) rate = Math.min(20, s.escapeFactor * 2)
  else if (s.bait > 0) rate = Math.max(1, Math.floor(s.escapeFactor / 4))
  else rate = s.escapeFactor
  return roll(rng, 100) < rate * 5
}

export type WatchKind = 'watch' | 'angry' | 'eating'

// Tour du monstre qui ne fuit pas (0x8016958) : les compteurs baissent ; colère finie = facteur de capture d'origine.
export function watch(s: SafariState, catchRate: number): WatchKind {
  if (s.rock > 0) {
    s.rock--
    if (s.rock > 0) return 'angry'
    s.catchFactor = Math.floor((catchRate * 100) / 1275)
    return 'watch'
  }
  if (s.bait > 0) {
    s.bait--
    if (s.bait > 0) return 'eating'
  }
  return 'watch'
}

// Taux de capture utilisé par la Safari Ball (0x802D458) : facteur × 1275 / 100, gardé sur un octet.
export function safariCatchRate(catchFactor: number): number {
  return Math.floor((catchFactor * 1275) / 100) & 0xff
}
