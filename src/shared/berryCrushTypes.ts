// Croque-Baies (les deux jeux) : données lues dans la ROM du joueur (main/gbaBerryCrush.ts), jamais mises en cache ni commitées.
import type { FontData } from './battleUi'

export interface CrushBerry {
  difficulty: number // nombre d'appuis que la baie demande
  powder: number // poudre qu'elle donne
}
export interface CrushRules {
  berries: CrushBerry[] // par baie (objet - 133), puis la Baie Enigma
  intro: number[][] // 5 secousses : [nombre, décalages...]
  shake: number[][] // secousses pendant le jeu selon le nombre de joueurs qui appuient : [nombre, décalages...]
  sparkle: number[][] // seuils d'étincelles (2 à 5 joueurs)
  big: number[] // seuils de grosses étincelles (2 à 5 joueurs)
}
export interface CrushSeatPos {
  id: number // 0 à 4 : case du couvercle
  winX: number // fenêtre du nom (en cases de 8 px)
  winY: number
  impactX: number
  impactY: number
  berryX: number
  berryDest: number
}
export interface CrushTexts {
  // phrases du jeu ; {1} {2} = tampons de texte, \f = page suivante
  ready: string
  waitPick: string
  gained: string
  saving: string
  again: string
  noBerries: string
  dropped: string
  timeUp: string
  standby: string
  times: string
  decimal: string
  berryName: string
  time: string
  speed: string
  silk: string
  min: string
  sec: string
  perSec: string
  percent: string
  pressRanking: string
  results: string
  neatRanking: string
  coopRanking: string
  powerRanking: string
  title: string
  speedRanking: string
  playersCount: string
  need: string[] // « il manque 1, 2, 3 joueurs »
  powder: string // « Poudre » (fenêtre du marchand)
}
export interface CrushSounds {
  ball: number
  fall: number
  crunch: number // le couvercle qui tombe et la fin
  fail: number
  select: number
  hit: number // un joueur appuie
  hits: number // plusieurs en même temps
  music: number | null
}
export interface CrushAssets {
  tiles: string // tuiles 4 bits du broyeur (base64)
  pal: number[] // 12 palettes de 16 couleurs
  lid: string // carte du couvercle (32 x 10 cases)
  cap: string // carte du bord du récipient
  bg: string // carte du fond
  nameMap: string // bandes des fenêtres de noms (5 x 2 rangées de 10 cases)
  core: string // sprite 64x64
  impact: string // 7 images 32x32
  sparkle: string // 14 images 16x16
  digits: string // chiffres 8x16 (10 chiffres puis le séparateur)
  corePal: number[]
  effectPal: number[]
  timerPal: number[]
  seats: CrushSeatPos[]
  rules: CrushRules
  texts: CrushTexts
  se: CrushSounds
  font: FontData | null
}

export interface CrushPayload {
  assets: CrushAssets
  player: string
  bag: Record<number, number> // baies du Sac (objet -> nombre)
  powder: number
  records: number[] // meilleures vitesses à 2, 3, 4 et 5 joueurs (256es d'appuis par seconde)
}
