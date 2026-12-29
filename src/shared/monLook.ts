// Ce qui distingue l'image d'un individu de celle de son espèce : sexe, forme, taches.
import { letterOf, UNOWN_NUM } from './unown'

export interface MonLook {
  female?: boolean
  /** Numéro de forme (0 ou absent = forme de base). */
  form?: number
  /** Forme prise en combat (Méga...), nom du simulateur : image et modèle d'Ultra-Soleil. */
  forme?: string
  /** Nombre propre à l'individu (place des taches). */
  seed?: number
  /** Demandé par l'écran de combat : à Sinnoh, joindre les images et places de la scène DS. */
  scene?: boolean
  /** Demandé par l'écran de combat : images du style d'un autre jeu (shared/battleStyle). */
  style?: import('./battleStyle').BattleStyle
}

// (Zarbi : la forme est sa lettre.)

// Formes que le jeu sait créer (rang = numéro de forme).
export const FORM_IDS: Record<number, string[]> = {
  412: ['burmy', 'burmysandy', 'burmytrash'],
  413: ['wormadam', 'wormadamsandy', 'wormadamtrash'],
  422: ['shellos', 'shelloseast'],
  423: ['gastrodon', 'gastrodoneast'],
  646: ['kyurem', 'kyuremwhite', 'kyuremblack'] // Unys : fusions
}
const SPOTTED = 327

const hash = (text: string): number => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5)

/** Forme et taches d'un individu ; undefined si son image est celle de l'espèce. Le sexe est lu à part. */
export function monLook(speciesId: string, num: number, uid: string, letter?: number): MonLook | undefined {
  if (num === UNOWN_NUM) {
    const l = letterOf({ uid, letter, species: speciesId })
    return l > 0 ? { form: l } : undefined
  }
  const form = FORM_IDS[num]?.indexOf(speciesId.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? 0
  if (form > 0) return { form }
  return num === SPOTTED ? { seed: hash(uid) } : undefined
}
