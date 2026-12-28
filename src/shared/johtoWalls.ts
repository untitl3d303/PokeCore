// Arène de Parmanie : les murs invisibles qui s'allument quand on les heurte.
import type { DecorPiece } from './johtoDecor'

export interface JohtoWalls {
  sound: number
  frames: DecorPiece[][] // par modèle : les images de l'allumage, à 30 par seconde
  walls: [x: number, y: number, model: number][] // case heurtée ; l'image se pose au centre de la case, décalée
  offsets: [number, number][] // par mur : décalage de l'image (cases)
}
