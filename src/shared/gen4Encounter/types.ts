// Entrée en combat de Platine : ce que la console affiche à une image donnée (30 images de jeu par seconde).
// Coordonnées de l'écran de la console (256 x 192) ; le dessin les étend à la fenêtre.

export interface Cam {
  d: number // distance à la cible
  pitch: number // angles en unités de 1/65536 de tour
  yaw: number
  fov: number // demi-angle vertical
}

export const FIELD_CAM: Readonly<Cam> = { d: 0x29aec1 / 4096, pitch: 0x10000 - 0xd602, yaw: 0, fov: 0x5c1 }

export interface Sprite {
  img: string
  x: number // centre
  y: number
  sx: number
  sy: number
  rot: number // 1/65536 de tour, sens horaire
  alpha: number // 0 à 1
  mosaic: number // taille du bloc - 1
  dim: number // part de noir mêlée aux couleurs (silhouette)
  /** Bandeau de la Ligue : la couleur du bord est prolongée jusqu'au bord de la fenêtre. */
  edge?: 'left' | 'right'
}

/** Zones noires posées sur la carte (et sur les sprites quand elles viennent d'une fenêtre de la console). */
export type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number }
  | { t: 'circle'; r: number; cy: number } // visible à l'intérieur seulement
  | { t: 'bands'; fill: number } // trois bandes qui se remplissent vers le bas (0 à 1)
  | { t: 'grow'; l: number; u: number; r: number; d: number } // rectangle noir qui grandit
  | { t: 'cross'; angle: number } // deux coins noirs par axe (angle en 1/65536 de tour)
  | { t: 'split'; x: number; y: number } // l'écran se coupe en deux moitiés qui se retirent
  | { t: 'fan'; wedges: [number, number][] } // secteurs peints, symétriques par rapport au centre

export interface Scene {
  cam: Cam
  /** Éclat de tout l'écran : -16 noir, 16 blanc. */
  bright: number
  /** Part de noir sur la carte seule (0 à 1). */
  dim: number
  /** Bandes de `rows` lignes qui partent en sens opposés ; x en points de la console. */
  slice: { x: number; rows: number } | null
  /** Décalage horizontal de chaque ligne de la console (eau). */
  shake: number[] | null
  /** Flou de mouvement : poids de l'image courante et de la précédente (sur 16). */
  blur: { a: number; b: number } | null
  /** Fenêtres de la console : cachent la carte et les sprites. */
  mask: Shape | null
  /** Peinture noire sous les sprites. */
  paint: Shape[]
  sprites: Sprite[]
  /** Bandeau d'un Champion : défilement, et avancée du volet en zigzag (255 = rien, 0 = entier). */
  banner: { scroll: number; edge: number } | null
  name: { x: number; y: number } | null
  /** Particules à créer à cette image. */
  emit: { system: number; emitters: number } | null
  particles: boolean
  /** Particules derrière les portraits. */
  particlesBehind: boolean
  /** Plans de fond qui couvrent la carte (le premier dessous), répétés ; x, y : point de l'image au coin de l'écran. */
  layers?: { img: string; x: number; y: number }[]
}

/** Tables lues dans la ROM du joueur. */
export interface EncounterTables {
  /** Positions de caméra successives des créatures mythiques. */
  camera: { pitch: number; yaw: number; fov: number; delay: number }[]
  /** Balls des sbires Galaxie : départ, arrivée, élan sur x et y ; attente ; tour. */
  balls: { x: number; endX: number; vx: number; y: number; endY: number; vy: number; delay: number; rot: number }[]
  /** Secteurs du chef Galaxie, en degrés. */
  fan: [number, number][]
  /** Ordre des colonnes des carrés noirs. */
  columns: number[]
  /** Ligue : images de jeu jusqu'à la fin des premières particules. */
  burst: number
}

export type EffectId =
  | `${'' | 'd-'}${'herbe' | 'eau' | 'grotte'}-${'bas' | 'haut'}`
  | 'champion' | 'conseil' | 'maitre' | 'galaxie-sbire' | 'galaxie-chef' | 'mythe' | 'legende' | 'double' | 'zone'

export interface EncounterSpec {
  id: EffectId
  tables: EncounterTables
  /** HeartGold : quand il est là, id et tables de Platine sont ignorés. */
  hg?: { effect: number; tables: HgTables }
}

export type HgTables = Record<string, unknown>
