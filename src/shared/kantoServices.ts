// Services et petits effets de Kanto (Rouge Feu / Vert Feuille) : numéros de la table gSpecials.
// Aucun de ces numéros n'est la cible d'un special Émeraude (voir kantoSpecials.test.ts).
export const NAME_RATER_CHANGED = 123 // surnom changé ? ({STR_VAR_3} = ancien surnom)
export const BIG_GUY_OR_GIRL = 148 // {STR_VAR_1} selon le sexe du joueur
export const SET_HIDDEN_ITEM_FLAG = 150 // drapeau VAR_0x8004 (objets cachés, portes de la Sylphe)
export const LEAD_FRIENDSHIP = 230
export const SHAKE_SCREEN = 310
export const PARTY_MON_SPECIES = 327
export const OT_NAME_NOT_PLAYER = 336
export const SET_SEEN_MON = 355
export const PARTY_HAS_SPECIES = 380
export const FOSSIL_OPEN = 395
export const FOSSIL_CLOSE = 396
export const DAISY_MASSAGE = 407
export const PARTY_HAS_OWN_SPECIES = 436
export const FACING_DIRECTION = 426

// Joués par le processus principal (src/main/kantoParty.ts) : VAR_0x8004 = place ou espèce (numéro interne).
export const KANTO_PARTY_SPECIALS = [LEAD_FRIENDSHIP, PARTY_MON_SPECIES, OT_NAME_NOT_PLAYER, SET_SEEN_MON, PARTY_HAS_SPECIES, DAISY_MASSAGE, PARTY_HAS_OWN_SPECIES]

// Compteur de pas du massage (Daisy) : un massage seulement après 500 pas. La nouvelle partie le met à 500.
export const VAR_MASSAGE_STEPS = 0x4025
export const MASSAGE_COOLDOWN = 500
export const massageStep = (vars: Record<number, number>): void => {
  if ((vars[VAR_MASSAGE_STEPS] ?? 0) < MASSAGE_COOLDOWN) vars[VAR_MASSAGE_STEPS] = (vars[VAR_MASSAGE_STEPS] ?? 0) + 1
}

// Image de fossile du musée : 64 x 64 (base64) placée comme dans le jeu (VAR_0x8005 / 0x8006 = case de la fenêtre).
export interface FossilPic {
  png: string
  x: number // coin haut gauche sur l'écran GBA de 240 x 160
  y: number
}
export const fossilPlace = (col: number, row: number): { x: number; y: number } => ({ x: col * 8 + 8, y: row * 8 + 8 })

// Bonheur gagné au massage : `deltas` = 3 paliers lus dans la ROM (moins de 100, moins de 200, au-delà).
export function massagedFriendship(f: number, deltas: readonly number[], soothe: boolean, luxury: boolean): number {
  let d = deltas[f > 199 ? 2 : f > 99 ? 1 : 0] ?? 0
  if (d > 0 && soothe) d = Math.floor((d * 150) / 100)
  let next = f + d
  if (d > 0 && luxury) next++
  return Math.max(0, Math.min(255, next))
}
