// Traduction des textes écrits par l'appli (launcher, menus, HUD) : tr('Jouer', 'Play').
// Chaque processus (main, fenêtre) garde sa langue ; les textes de la ROM ne passent jamais par ici.
import type { Lang } from './index'
import { withWords } from './words'

let cur: Lang = 'fr'

export function setTrLang(l: Lang): void {
  cur = l
}

export function trLang(): Lang {
  return cur
}

// Jetons {#Mon}, {#Dex}, {#Ball}... remplacés par les mots de la ROM (voir ./words).
export function tr(fr: string, en: string): string {
  return withWords(cur === 'en' ? en : fr)
}

// Choix d'une valeur quelconque selon la langue (tableaux, fonctions...).
export function trPick<T>(fr: T, en: T): T {
  const v = cur === 'en' ? en : fr
  return (typeof v === 'string' ? withWords(v) : v) as T
}
