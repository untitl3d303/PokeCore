// Mécanismes d'Unys en 3D (cocons de la 3e arène, wagonnets de Méanville, statues de la 7e, nénuphars de la 8e) : ce que
// le fil du décor envoie à la fenêtre.
import type { FieldModel, FieldTexture } from './fieldPack'

/** Un modèle posé hors des blocs. `key` : la place qu'il prend (le suivant de même clé le remplace). */
export interface FieldMechItem {
  key: number
  id: string
  x: number // unités du monde
  y: number
  z: number
  poses: number // images toutes faites : la dernière est celle du repos
  stay?: boolean // il reste au bout de sa piste
  loop?: number // images du jeu d'un tour : les poses tournent sans fin (bulles)
  track?: number[] // x y z à chaque image du trajet, à la place de x y z ; il disparaît à la fin
  /** Stade : animation jouée depuis `start` (ms), `frames` images du jeu puis reprise à `from` (= frames : arrêtée). */
  play?: { frames: number; from: number; start?: number; until?: number }
}

export interface FieldGrassArt {
  w: number
  h: number
  faces: Uint8Array[] // RGBA, une par image
}

export interface FieldMech {
  grass?: FieldGrassArt[] // effets du terrain : les 8 sortes d'herbe de la saison
  models: FieldModel[]
  textures: FieldTexture[]
  items: FieldMechItem[]
  path: number[] // x y z du héros à chaque image du jeu ; un seul point : où il se tient
  climb?: number[] // ascenseur : hauteur du héros à chaque image, là où il se tient ; il y reste si elle n'est pas 0
  spin?: number // images du jeu que durent les poses, sans trajet du héros
  stands: number[] // [case x, case z, hauteur]... où quelqu'un se tient en hauteur (cases du monde)
  riders?: number[][] // ceux qui suivent le trajet : x y z à chaque image, le premier point étant leur case de départ
  hide?: boolean // le héros n'est pas montré pendant ce trajet
  zoom?: [number, number, number] // recul de la caméra (unités), en combien d'images, puis retour en combien
}
