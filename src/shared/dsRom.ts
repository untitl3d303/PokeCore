// ROM Nintendo DS facultative (versions blanche 2 et noire 2) : noms, images et cris des monstres 387 à 649,
// et images de tous les monstres si le joueur le choisit.
import { tr } from './lang/tr'

// « oldest » : image de la plus ancienne génération disponible (GBA jusqu'à 386, DS ensuite) ; « ds » : DS pour tous.
export type SpriteSource = 'oldest' | 'ds'

export interface DsRomView {
  status: 'none' | 'ok' | 'missing' // missing = fichier déplacé, supprimé ou changé
  title?: string
  code?: string
  path?: string
  sprites: SpriteSource
}

export interface DsCry {
  rate: number
  pcm: Int16Array
}

const VERSIONS: Record<string, () => string> = {
  IRD: () => tr('Version Blanche 2', 'White Version 2'),
  IRE: () => tr('Version Noire 2', 'Black Version 2')
}

// Nom de la version d'après le code de l'en-tête (4 lettres, la dernière = langue) ; null = jeu non géré.
export function dsTitle(code: string): string | null {
  return VERSIONS[code.slice(0, 3)]?.() ?? null
}
