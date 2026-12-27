// Noms français (créatures, attaques, lieux) : chaque banque est reconnue à ses premières lignes.
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { readGen4Text } from './gen4Text'

export const TEXT_ARCHIVE = 'msgdata/pl_msg.narc'
/** Première ville du jeu : sert à reconnaître la banque des lieux et à contrôler les cartes. */
export const START_TOWN = 'Bonaugure'
/** La même ville, sur une ROM anglaise. */
export const START_TOWN_EN = 'Twinleaf Town'

export interface Gen4Names {
  species: string[] // indice = numéro national
  moves: string[] // indice = numéro d'attaque
  places: string[] // indice = « nom de lieu » des en-têtes de zone
}

export function readGen4Names(rom: NdsRom): Gen4Names {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const w = dsWord(rom)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = banks.find(ok)
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  return {
    species: find('créatures', (t) => t.length >= 494 && t[1] === w('BULBIZARRE', 'BULBASAUR') && t[25] === 'PIKACHU'),
    moves: find('attaques', (t) => t.length >= 468 && t[1] === w('Ecras’Face', 'Pound') && t[33] === w('Charge', 'Tackle')),
    places: find('lieux', (t) => t.length < 256 && t.includes(w(START_TOWN, START_TOWN_EN)))
  }
}
