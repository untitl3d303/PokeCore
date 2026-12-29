// Banques de textes d'Ultra-Soleil utiles au {#Dex} et aux noms du combat (français ou anglais).
import { openGarc } from './garc'
import { parseGameText } from './gameText'
import type { Rom3ds } from './rom'

export const TEXT_BANKS = {
  itemTexts: 39,
  itemNames: 40,
  species: 60,
  natures: 92,
  abilityNames: 101,
  abilityTexts: 102,
  types: 112,
  moveTexts: 117,
  moveNames: 118,
  formNames: 119,
  categories: 121,
  /**
   * Le {#Dex} du programme (module Zukan) prend la banque 124 quand la version vaut 32, sinon la 125 ;
   * la table d'évolutions donne Solgaleo à la version 32 et Lunala à la 33 : 124 = Ultra-Soleil, 125 = Ultra-Lune.
   */
  ultraSun: 124,
  ultraMoon: 125
} as const

export type Bank = keyof typeof TEXT_BANKS
export type Texts = (bank: Bank) => string[]

/** retire les codes d'affichage (variables) et les césures de ligne du jeu */
export const cleanText = (s: string): string => s.replace(/\u0010[\s\S]*$/, '').replace(/\s*\n\s*/g, ' ').trim()

export function gameTexts(rom: Rom3ds, lang: 'fr' | 'en'): Texts {
  const garc = openGarc(rom, lang === 'en' ? 'a/0/3/2' : 'a/0/3/3')
  const cache = new Map<Bank, string[]>()
  return (bank) => {
    let t = cache.get(bank)
    if (!t) cache.set(bank, (t = parseGameText(garc.get(TEXT_BANKS[bank]))))
    return t
  }
}
