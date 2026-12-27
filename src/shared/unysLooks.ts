// Apparences des personnages d'Unys pour la scène. Celles de la ROM sont décalées loin des héros et des numéros de
// Sinnoh ; les apparences « variables » reprennent les numéros de Sinnoh, que GameView sait déjà remplacer.
import { SINNOH_LOOK, VARIABLE_LOOKS } from './sinnohLooks'

export const UNYS_LOOK = 100000
const VARIABLE_FIRST = 162 // 16 numéros de la ROM : l'image est dans les variables 0x4020 à 0x402F
const VARIABLE_COUNT = 16

export const isUnysVariable = (code: number): boolean => code >= VARIABLE_FIRST && code < VARIABLE_FIRST + VARIABLE_COUNT

/** Numéro de personnage de la ROM -> apparence du moteur. */
export const unysLook = (code: number): number => (isUnysVariable(code) ? SINNOH_LOOK + VARIABLE_LOOKS[0] + code - VARIABLE_FIRST : UNYS_LOOK + code)

/** Variable (numéro de la ROM) qui porte l'image d'une apparence variable. */
export const unysLookVar = (code: number): number => 0x4020 + code - VARIABLE_FIRST

/** Apparence que GameView demande quand une variable vaut `code` (planches à fournir sous ce numéro). */
export const unysResolved = (code: number): number => SINNOH_LOOK + code
