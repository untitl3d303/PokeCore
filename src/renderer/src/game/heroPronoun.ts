import type { Pronoun } from '@shared/pronoun'

// Pronom du héros de la partie en cours ; null = pas choisi à part (l'apparence décide).
let mine: Pronoun | null = null
export function setHeroPronoun(p: Pronoun | null | undefined): void {
  mine = p ?? null
}
export const heroPronoun = (): Pronoun | null => mine
