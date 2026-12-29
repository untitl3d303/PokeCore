// Terrains de combat de la 7e génération : mêmes maillages, matières et textures que les {#Mon} (types.ts).
import type { Model, Motion, Texture, Track } from './types'

/** Couleur constante d'une matière qui change dans le temps (pluie, neige, éclats). */
export interface ColorTrack {
  material: string
  /** indice dans Material.colors (0 à 5), égal au numéro de l'étage de combinaison qui la lit */
  color: number
  /** rouge, vert, bleu, alpha de 0 à 1 ; null = garder la couleur de la matière */
  channels: (Track | null)[]
}

export interface StageMotion extends Motion {
  colors: ColorTrack[]
}

/** G : sol, N : décor autour (anneau troué au milieu), F : lointain, B : objets animés */
export type StageVariant = 'G' | 'N' | 'F' | 'B'

export interface StageInfo {
  /** numéro d'entrée dans l'archive */
  id: number
  /** nom interne du modèle, ex. btl_G_kusa */
  name: string
  variant: StageVariant
  /** nom du lieu dans le nom interne, ex. kusa */
  place: string
}

export interface Stage extends StageInfo {
  model: Model
  textures: Record<string, Texture>
  /** mouvements par numéro d'emplacement de l'archive (1 = décor au repos) */
  motions: Record<number, StageMotion>
}

/** morceaux du ciel : nuages, lune (nuit), ciel couvert, ciel clair, soleil */
export type SkyPartName = 'cloud' | 'moon' | 'cloudy' | 'sunny' | 'sun'

export interface SkyPart {
  name: SkyPartName
  model: Model
  textures: Record<string, Texture>
  motions: StageMotion[]
}
