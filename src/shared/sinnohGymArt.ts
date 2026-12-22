// Images des pièces mobiles des arènes de Sinnoh, dessinées depuis les modèles 3D de la ROM : types et placement.
export interface GymPiece {
  png: string // base64 ; images côte à côte s'il y en a plusieurs
  w: number // largeur d'une image
  h: number
  ax: number // place de l'origine du modèle dans l'image
  ay: number
  frames: number
}

export interface GymArt {
  pieces: Record<string, GymPiece>
  se: Record<string, number> // bruitage -> numéro de séquence de la ROM
}

/** Même projection que le décor : une hauteur remonte l'image à l'écran. */
export const GYM_LIFT = 0.6

/** Point de l'écran (pixels de la carte) d'un point du monde ; (x, z) au sol, y en hauteur. */
export const gymPoint = (x: number, z: number, y = 0): [number, number] => [x, z - GYM_LIFT * y]
