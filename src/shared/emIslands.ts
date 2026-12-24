// Îles d'événement d'Émeraude et clés de l'Épave : numéros Émeraude dans gSpecials, drapeaux, variables et cartes
// (scripts des ROM FR/USA, vérifiés par src/main/romEmIslands.test.ts). La logique commune est dans eventIslands.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// --- Épave (Route 108) : « la clé de cette cabine est-elle trouvée ? » -> drapeau de l'objet caché, rangé dans VAR_0x8004 ---
const ROOM_KEY_FLAGS: Record<number, number> = { [em(290)]: 0x213, [em(291)]: 0x214, [em(292)]: 0x215, [em(293)]: 0x216 }
export const EM_ROOM_KEY_SPECIALS = Object.keys(ROOM_KEY_FLAGS).map(Number)
export function emRoomKey(id: number, vars: Record<number, number>, flags: Set<number>): number | undefined {
  const flag = ROOM_KEY_FLAGS[id]
  if (flag === undefined) return undefined
  vars[0x8004] = flag
  return flags.has(flag) ? 1 : 0
}

// --- Specials des îles ---
export const EM_LATI_BATTLE = em(325) // StartLatiBattle : combat du seteventmon (machine à scripts)
export const EM_DEOXYS_INTERACTION = em(480)
export const EM_DEOXYS_PALETTE = em(481)
export const EM_MEW_ABOVE_GRASS = em(503) // VAR_0x8004 = 0 : Mew trouvé, la partie de cache-cache est finie
export const EM_MEW_GRASS_DONE = em(510) // herbe qui s'agite pendant qu'il sort : pas d'image ici
export const EM_WING_FLAP = em(509)
export const EM_ISLAND_HOST_SPECIALS = [EM_DEOXYS_INTERACTION, EM_DEOXYS_PALETTE, EM_MEW_ABOVE_GRASS, EM_WING_FLAP]

export const EM_SE_TRIANGLE_RESET = 196
export const EM_SE_TRIANGLE_MOVE = 260
export const EM_SE_WING_FLAP = 157
export const EM_SE_ROCK_BREAK = 87
export const EM_FLDEFF_DESTROY_DEOXYS_ROCK = 65

export const EM_DEOXYS_KEYS = { steps: 0x4034, num: 0x4035 }
export const EM_FLAG_DEOXYS_SOLVED = 0x8d4
export const EM_BIRTH_ISLAND = { group: 26, map: 58 }
export const EM_FARAWAY_INTERIOR = { group: 26, map: 57 }
export const VAR_MEW_STEPS = 0x403a
export const MEW_FOUND = 0xffff
export const FLAG_HIDE_MEW = 0x2ce
export const FLAG_CAUGHT_MEW = 0x1ca

// Un pas sur l'Île Aurore (au-delà de 99 le compteur repart à zéro, comme le jeu).
export function emBirthIslandStep(group: number, map: number, vars: Record<number, number>): void {
  if (group !== EM_BIRTH_ISLAND.group || map !== EM_BIRTH_ISLAND.map) return
  const n = (vars[EM_DEOXYS_KEYS.steps] ?? 0) + 1
  vars[EM_DEOXYS_KEYS.steps] = n > 99 ? 0 : n
}

// --- Bateau de Nénucrique : une destination par ticket (objet dans le Sac + drapeau du bateau) ---
export interface EventDestination {
  choice: number // valeur de VAR_RESULT lue par le script du port
  item: number
  ship: number // drapeau « le bateau y va »
  shown: number // ticket déjà montré (posé par le menu « première fois »)
  received?: number // drapeau « ticket reçu » ; absent : celui du bateau
  map: { group: number; map: number } // carte d'arrivée (nom du lieu lu dans la ROM)
}
export const EM_EVENT_DESTINATIONS: EventDestination[] = [
  { choice: 2, item: 275, ship: 0x8b3, shown: 0x1ae, map: { group: 26, map: 9 } }, // Passe Éon -> Île du Sud
  { choice: 3, item: 370, ship: 0x8e0, shown: 0x1db, received: 0x13b, map: { group: 26, map: 67 } }, // Ticket Mystik -> Roc Nombril
  { choice: 4, item: 371, ship: 0x8d5, shown: 0x1af, received: 0x13a, map: { group: 26, map: 59 } }, // Ticket Aurore -> Île Aurore
  { choice: 5, item: 376, ship: 0x8d6, shown: 0x1b0, received: 0x13c, map: { group: 26, map: 56 } } // Vieille Carte -> Île Lointaine
]

// Destinations du menu, dans l'ordre du jeu. `firstTime` (VAR_0x8004 = 1) : seulement les tickets jamais montrés, marqués montrés.
export function eventDestinations(firstTime: boolean, has: (item: number) => boolean, flags: Set<number>): EventDestination[] {
  const out = EM_EVENT_DESTINATIONS.filter((d) => has(d.item) && flags.has(d.ship) && !(firstTime && flags.has(d.shown)))
  if (firstTime) for (const d of out) flags.add(d.shown)
  return out
}
