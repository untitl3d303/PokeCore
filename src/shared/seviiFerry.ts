// Bateau des Îles Sevii (Passe Arc-en-ciel) : menu des destinations (2 pages), numéro du bateau, quai de Carmin.
// Numéros de specials Rouge Feu. La scène et le trajet restent le special 379 (scriptVm).
export const DRAW_SEAGALLOP_MENU = 423 // DrawSeagallopDestinationMenu (0x809D908) : VAR_0x8004 = départ, VAR_0x8005 = page
export const GET_SEAGALLOP_DESTINATION = 424 // GetSelectedSeagallopDestination
export const GET_SEAGALLOP_NUMBER = 425 // GetSeagallopNumber : VAR_0x8004 = départ, VAR_0x8006 = arrivée
export const IS_LEFT_OF_VERMILION_SAILOR = 429 // IsPlayerLeftOfVermilionSailor (0x8147350)
export const SEVII_FERRY_SPECIALS = [DRAW_SEAGALLOP_MENU, GET_SEAGALLOP_DESTINATION, GET_SEAGALLOP_NUMBER, IS_LEFT_OF_VERMILION_SAILOR]

export const MENU_CANCEL = 127 // SCR_MENU_CANCEL
export const DEST_MORE = 254 // « Autre » : l'autre page
export const DEST_COUNT = 8 // Carmin puis les îles 1 à 7 (Cramois'Île, Roc Nombril et Île Aurore : menus de script)

// Destinations affichées par une page (le port de départ n'y est pas), dans l'ordre du menu.
export function seagallopPage(origin: number, page: number): number[] {
  let dest = page === 1 ? (origin < 5 ? 5 : 4) : 0
  const list: number[] = []
  while (list.length < (page === 1 ? 3 : 4)) {
    if (dest !== origin) list.push(dest)
    dest = (dest + 1) % DEST_COUNT
  }
  return list
}

// Choix du menu (ligne, ou 127 = annulé) -> destination, DEST_MORE ou MENU_CANCEL (la dernière ligne « quitter »).
export function seagallopSelected(origin: number, page: number, choice: number): number {
  if (choice === MENU_CANCEL) return MENU_CANCEL
  const list = seagallopPage(origin, page)
  if (choice >= 0 && choice < list.length) return list[choice]
  return choice === list.length ? DEST_MORE : MENU_CANCEL
}

export function seagallopNumber(origin: number, dest: number): number {
  const either = (n: number): boolean => origin === n || dest === n
  const both = (lo: number, hi: number): boolean => origin >= lo && origin <= hi && dest >= lo && dest <= hi
  if (either(8)) return 1 // Cramois'Île
  if (either(0)) return 7 // Carmin
  if (either(9)) return 10 // Roc Nombril
  if (either(10)) return 12 // Île Aurore
  if (both(1, 3)) return 2
  if (both(4, 5)) return 3
  if (both(6, 7)) return 5
  return 6
}

// Au refus à Carmin, le joueur resté sur le quai (à gauche du marin) remonte d'une case.
export function isLeftOfVermilionSailor(group: number, map: number, x: number): boolean {
  return group === 3 && map === 5 && x < 24
}
