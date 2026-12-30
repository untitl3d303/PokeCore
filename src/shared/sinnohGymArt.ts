// Images des pièces mobiles des arènes de Sinnoh, dessinées depuis les modèles 3D de la ROM : types et placement.
export interface GymPiece {
  png: string // base64 ; images côte à côte (ou en grille) s'il y en a plusieurs
  w: number // largeur d'une image
  cols?: number // images par ligne quand elles sont rangées sur plusieurs lignes
  h: number
  ax: number // place de l'origine du modèle dans l'image
  ay: number
  frames: number
  lift?: number // pièce plate qui tourne : sa hauteur, en pixels, retirée de l'image pour ne pas tourner avec elle
}

/** Salle dont le niveau d'eau change (Verchamps) : cadre en pixels de la carte, images en base64. */
export interface GymRelief {
  x: number
  y: number
  w: number
  h: number
  heights: string // hauteur de chaque pixel du décor, en gris (shared/sinnohGymWater)
  fronts: GymFront[] // par niveau d'eau : ce qui passe devant les personnages
  flow?: GymFlow
}

/** Surface de l'eau qui défile (animation du modèle dans la ROM). */
export interface GymFlow {
  map: string // image de la pièce « water » : rouge et vert = point de la texture, là où l'eau se voit
  tile: string // la texture
  shifts: [number, number][] // glissement en points de texture, une entrée par trentième de seconde, en boucle
}

/** Décor qui cache les personnages, une bande par rangée de cases, empilées dans une seule image. */
export interface GymFront {
  png: string
  bands: { row: number; x: number; y: number; w: number; h: number; at: number }[] // place sur la carte ; at = ligne dans l'image
}

export interface GymArt {
  relief?: GymRelief
  pieces: Record<string, GymPiece>
  camera?: { distance: number; pitch: number } // Joliberges : caméra de la salle, pour les étages vus d'en haut
  se: Record<string, number> // bruitage -> numéro de séquence de la ROM
}

/** Même projection que le décor : une hauteur remonte l'image à l'écran. */
export const GYM_LIFT = 0.6

/** Point de l'écran (pixels de la carte) d'un point du monde ; (x, z) au sol, y en hauteur. */
export const gymPoint = (x: number, z: number, y = 0): [number, number] => [x, z - GYM_LIFT * y]
