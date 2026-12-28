// Pokéathlon : Cartes Mémo, lignes de l'écran des données et records des parcours (règles pures).
import { addPoints, athlonPoints, type AthlonSave } from './johtoAthlon'

export const CARD_COUNT = 27
export const CARD_GROUP = 6
export const CARD_FIRST_DS = 505 // « Carte Mémo 01 »
export const COURSE_COUNT = 5
export const DATA_LINES = [10, 10, 9] // lignes par catégorie : générales, épreuves, actions

/** Nombre de cartes possédées à la suite depuis la première : c'est le compte des scripts. */
export function cardsInARow(save: AthlonSave | undefined): number {
  let n = 0
  while (n < CARD_COUNT && save?.cards?.includes(n)) n++
  return n
}

/** Carte en vente au rang `k` (0 à 5) du lot courant ; -1 si aucune ou déjà prise. */
export function cardOffer(save: AthlonSave | undefined, k: number): number {
  const first = cardsInARow(save)
  const card = Math.floor(first / CARD_GROUP) * CARD_GROUP + k
  return k < 0 || k >= CARD_GROUP || first >= CARD_COUNT || card >= CARD_COUNT || save?.cards?.includes(card) ? -1 : card
}

/** 1 achetée, 0 pas assez de points, 2 déjà possédée. */
export function buyCard(save: AthlonSave, card: number, price: number): 0 | 1 | 2 {
  if (save.cards?.includes(card)) return 2
  if (athlonPoints(save) < price) return 0
  addPoints(save, -price)
  save.cards = [...(save.cards ?? []), card]
  return 1
}

// Ligne de l'écran des données -> relevé. 0 à 17 = les numéros que les scripts lisent ; 100 + ligne sinon.
// La 5e ligne (premières places) est la somme des dix épreuves. Correspondance supposée.
const BY_LINE: Record<number, number> = { 0: 12, 1: 10, 20: 13, 21: 16, 22: 14, 23: 15, 24: 17 }

export function dataValue(save: AthlonSave | undefined, line: number): number {
  const records = save?.records ?? {}
  if (line === 4) return Array.from({ length: 10 }, (_, i) => records[i] ?? 0).reduce((a, b) => a + b, 0)
  return records[line >= 10 && line < 20 ? line - 10 : BY_LINE[line] ?? 100 + line] ?? 0
}

/** Range un score de parcours parmi les cinq meilleurs ; à remplir par les épreuves. */
export function addCourseScore(save: AthlonSave, course: number, score: number): void {
  if (course < 0 || course >= COURSE_COUNT || !Number.isFinite(score)) return
  const courses = (save.courses ??= {})
  courses[course] = [...(courses[course] ?? []), Math.max(0, Math.floor(score))].sort((a, b) => b - a).slice(0, 5)
}
