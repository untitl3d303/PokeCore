// Ce que l'écran de combat de Sinnoh reçoit de la ROM Platine, et ses places : écran de 256 x 192, la scène
// en occupe les 152 lignes du haut : 8 de plus que sur la console, la créature du joueur et son terrain sont entiers.
import type { MonAnimStep } from './gen4MonAnim'

export const G4_SCENE = { w: 256, h: 152 } as const
/** Bande du bas : 64 lignes, soit 30 % de l'écran comme à Kanto et Hoenn (48 sur 160) ; 216 en tout, 5 fois 1080. */
export const G4_BAND_H = 64
export const G4_BG = { w: 512, h: 256 } as const

export interface G4Image {
  src: string
  w: number
  h: number
  /** Coin par rapport au point de pose. */
  x: number
  y: number
}

export interface G4Sequence {
  /** duration en images d'écran (60 par seconde). */
  frames: { pose: number; duration: number; x: number; y: number }[]
  loop: boolean
}

/** Dresseur : poses de 128 x 128 centrées sur le point de pose ; séquence 1 = entrée (face) ou lancer (dos). */
export interface G4Trainer {
  poses: string[]
  sequences: G4Sequence[]
}

export interface G4SceneData {
  bg: string // 512 x 256
  platforms: { player: G4Image; enemy: G4Image }
  foes: (G4Trainer | null)[] // vide en combat sauvage
  back: G4Trainer | null
  partner: G4Trainer | null
}

export interface G4SceneQuery {
  group: number
  index: number
  tile?: number
  grass?: boolean
  water?: boolean
  trainerId?: number
  trainerId2?: number
  species?: number
  partner?: boolean
  demo?: boolean // capture guidée : le compagnon combat à la place du joueur
  style?: import('./battleStyle').BattleStyle // combat montré avec le style d'un autre jeu
}

export interface G4MonSide {
  frames: [string, string] // images de 80 x 80
  /** Décalage vertical du centre de l'image par rapport à la place (espèce et lévitation). */
  dy: number
  shadow: { src: string; dx: number } | null // ombre 64 x 16, 36 pixels sous la place
  doll: { src: string; dy: number } // le leurre (attaque Clonage) et son propre décalage, à la place de celui de l'espèce
  anim: MonAnimStep[]
}

export interface G4Mon {
  front: G4MonSide
  back: G4MonSide
}

type Point = { x: number; y: number }
// Places de la console : [seul], [premier, second] ; 0 = joueur (de dos), 1 = adversaire (de face).
export const G4_PLACES: Record<0 | 1, { solo: Point; 0: Point; 1: Point }> = {
  0: { solo: { x: 64, y: 112 }, 0: { x: 40, y: 112 }, 1: { x: 80, y: 120 } },
  1: { solo: { x: 192, y: 50 }, 0: { x: 216, y: 50 }, 1: { x: 176, y: 42 } }
}
export const g4Place = (side: 0 | 1, slot: 0 | 1, doubles: boolean): Point => G4_PLACES[side][doubles ? slot : 'solo']
export const G4_SHADOW_DROP = 36

/** Un tour du jeu DS : 30 par seconde. Les tâches du combat avancent d'un pas par tour. */
export const G4_TICK_MS = 1000 / 30
/** Images des sprites (NANR) : comptées à 60 par seconde. */
export const G4_CELL_MS = 1000 / 60
/** Tours passés à ouvrir l'écran avant que plateformes et dresseurs arrivent. */
export const G4_OPEN_FRAMES = 28
/** Défilement du fond pendant l'arrivée : 33 tours à 4 pixels. */
export const G4_SCROLL_FRAMES = 33
/** Cadres de PV : entrent de 160 pixels, 24 par tour. */
export const G4_BOX_SLIDE = { px: 160, frames: 7 } as const
/** Arrivée des plateformes : 272 pixels à 8 par image. */
export const G4_SLIDE_FRAMES = 34
/** Chemin parcouru ici dans le même temps : 272 suffisent à la console, en 16/9 tout dépasserait déjà des bords. */
export const G4_SLIDE_PX = 368
/** Attente pendant que le dresseur adverse s'anime. */
export const G4_TRAINER_FRAMES = 96

/** Transition d'entrée en combat : l'effet choisi et ses images. */
export interface G4Transition {
  kind: string // local, champion, conseil, maitre, galaxie, mythe, legende, double, zone-combat
  place?: string // local : herbe, eau, grotte
  /** Les images de la console. */
  encounter: {
    spec: import('./gen4Encounter/types').EncounterSpec
    images: Record<string, G4Image>
    particles: string[] // en base 64
    ink: [string, string] | null
    name: string // nom du dresseur (écrans VS)
  }
}
