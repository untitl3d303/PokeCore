// Johto : les trois monstres de départ (numéros nationaux : Plante, Feu, Eau) et le drapeau « départ reçu ».
import { sinnohFlag, sinnohVar } from './sinnohFlags'

export const JOHTO_STARTERS: readonly number[] = [152, 155, 158]
export const JOHTO_GOT_STARTER = sinnohFlag(0x6a)
export const JOHTO_LAB_VAR = sinnohVar(0x4108) // avancée de la scène du labo

/** Le rival (1) prend le départ qui a l'avantage sur celui du joueur, le troisième (2) reste. */
export function johtoStarterFor(player: number, who: number): number {
  const i = JOHTO_STARTERS.indexOf(player)
  return i < 0 ? player : JOHTO_STARTERS[(i + who) % JOHTO_STARTERS.length]
}
