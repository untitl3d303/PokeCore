// Sinnoh : apparences des personnages. Numéros d'apparence DS décalés (loin du héros 0-2, 1100-1102).
export const SINNOH_LOOK = 2000

/** Apparences « variables » (101-116) : l'image est celle que le script a mise dans une variable (rival, partenaire...). */
export const VARIABLE_LOOKS: readonly [number, number] = [101, 116]
const LOOK_VAR = 0x4020 // première de ces variables (numéro DS), renumérotée par sinnohVar
export const SINNOH_LOOK_VAR = LOOK_VAR + 0x1000

/** Héros garçon et fille dans les planches de la ROM DS (le partenaire est celui qui n'est pas choisi). */
export const HERO_LOOKS = [0, 97]

/** Drapeau d'une nouvelle partie de Sinnoh tant que le joueur n'a pas dit « garçon ou fille ». */
export const SINNOH_ASK_GENDER = 0x2fffd

/** Type de mouvement « suit le joueur » passé à la scène (hors des types de npcMove). */
export const FOLLOW_MOVEMENT = 254

export const isVariableLook = (graphicsId: number): boolean => graphicsId >= SINNOH_LOOK + VARIABLE_LOOKS[0] && graphicsId <= SINNOH_LOOK + VARIABLE_LOOKS[1]

/** Numéro d'apparence à dessiner d'après les variables ; -1 = variable pas encore posée (personnage caché). */
export function variableLook(graphicsId: number, vars: Record<number, number>): number {
  const look = vars[SINNOH_LOOK_VAR + graphicsId - SINNOH_LOOK - VARIABLE_LOOKS[0]]
  return look === undefined ? -1 : SINNOH_LOOK + look
}
