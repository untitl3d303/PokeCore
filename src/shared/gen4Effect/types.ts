// Animations de combat de Platine : ce que le côté principal relève dans la ROM et ce que la machine produit.
// Repère écran : 256x192 pixels de la DS. Camps : 0 joueur, 1 adversaire, 2 et 3 leurs partenaires en double.
import type { ParticleSystem } from '../dsEffect/particles'
import type { Img } from '../dsImg'

/** Image 2D (découpage de cellules) et ses séquences ; x, y = coin de l'image par rapport au centre. */
export interface G4Sheet {
  cells: (Img & { x: number; y: number })[]
  anims: { loop: boolean; frames: { cell: number; time: number }[] }[]
}

/** Fond plein écran d'une attaque : une image 256x192 (ou plus) déjà coloriée, et sa version miroir si elle existe. */
export interface G4Bg {
  img: Img
  enemy?: Img // carte utilisée quand l'attaque vient de l'adversaire
}

export interface G4Request {
  move: number // numéro d'attaque (1-467), ou d'effet général si common
  common?: boolean
  attacker: number
  defender: number
  doubles: boolean
  weather?: number // 0 aucun, 1 pluie, 2 sable, 3 soleil, 4 grêle
  effectChance?: number
  magnitude?: number // Ampleur : puissance tirée (4 à 10)
  style?: import('../battleStyle').BattleStyle // combat montré avec le style d'un autre jeu
}

export interface G4Bundle {
  overlays: Record<number, Img>
  request: G4Request
  scripts: Record<string, Uint8Array> // « m12 » attaque, « s3 » effet général
  particles: Record<number, Uint8Array>
  sheets: Record<string, G4Sheet> // « char.pltt.cell.anim »
  bgs: Record<number, G4Bg>
  positions: Int32Array // table du jeu : 6 places x 12 usages x 2 projections x (x, y, z)
}

/** Effets sur le monstre d'un camp : ajoutés à sa place normale. */
export interface G4Mon {
  /** Ondulation : décalage de chaque ligne = amplitude * sin((ligne * step + phase) degrés). */
  wave?: G4MonWave
  other?: boolean // montre son autre image (Morphing)
  /** Lignes montrées : la créature s'enfonce, ressort du sol, ou se redessine depuis le bas (n pixels). */
  draw?: { kind: 'sink' | 'rise' | 'sketch'; n: number }
  mosaic?: number // 0 à 15 : pavés de mosaic+1 pixels
  line?: (screenY: number) => number // décalage de chaque ligne de l'écran
  mirage?: { amplitude: number; phase: number } // le décor ondule à travers la créature
  x: number
  y: number
  sx: number // 1 = taille normale
  sy: number
  rot: number // degrés, sens des aiguilles d'une montre
  alpha: number // 0-1
  hidden: boolean
  tint: { color: number; amount: number } | null // couleur RGB555, force 0-1
}

/** Image 2D à dessiner (centre en pixels de la DS). */
/** Copie d'une créature à dessiner derrière elle (décalage par rapport à sa place). */
export interface G4Ghost { battler: number; x: number; y: number; alpha: number; scale?: number }
export interface G4MonWave { phase: number; amplitude: number; step: number }

/** Motif `id` (stats) posé sur la seule silhouette de la créature, décalé de y pixels. */
export interface G4Overlay { battler: number; id: number; y: number; alpha: number }

export interface G4Sprite {
  sheet: string
  anim: number
  frame: number
  time: number
  x: number
  y: number
  sx: number
  sy: number
  rot: number
  alpha: number
  visible: boolean
}

export interface G4Sound {
  at: number // image (30 par seconde)
  id: number // numéro du bruitage
  pan: number // -117 à 117
  panTo?: number
  cry?: number // camp dont le cri est joué (id ignoré)
}

export interface G4State {
  ghosts: G4Ghost[]
  overlay: G4Overlay | null
  /** Ondulation du fond : décalage horizontal par ligne = amplitude * sin(ligne + phase), en degrés. */
  wave: { phase: number; amplitude: number } | null
  frame: number
  mons: G4Mon[]
  sprites: G4Sprite[]
  particles: { sys: ParticleSystem; flip: boolean }[]
  bg: { id: number; x: number; y: number; alpha: number; mirrored: boolean } | null
  bgTint: { color: number; amount: number } | null // fondu du décor
  gray: boolean // décor en gris
  shake: { x: number; y: number } // décalage du décor
  sounds: G4Sound[]
}
