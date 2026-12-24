// Ce que la ROM donne à l'écran de la machine à sous de Rouge Feu / Vert Feuille (main/gbaKantoSlot, gbaKantoSlotGfx).
import type { KantoSlotRules } from './kantoSlot'

export interface KantoSlotSounds {
  bet: number
  stop: number
  pin: number
  help: number
  jackpot: number
  win: number
}

export interface KantoSlotTexts {
  none: string // plus de jetons
  quit: string
}

export interface AnimFrame {
  frame: number // image dans la bande
  dur: number
}

export interface KantoSlotGfx {
  tiles: string // fond du meuble (base64), boutons enfoncés à partir de la tuile 0xC0
  map: string // grille 32 x 20 (base64)
  pal: number[] // palettes 0..4 du fond, puis lignes misées (5) et lignes gagnantes (6)
  lights: number[][] // palette 1 pendant un gain (3 états)
  backdrop: number // couleur derrière les rouleaux
  lineCells: number[][] // cases de la grille de chaque ligne
  buttons: number[][] // 4 cases de la grille par bouton
  squeeze: number[] // largeur des symboles par rangée d'écran à partir de la 43e (0x100 = normale)
  shade: number[] // assombrissement des mêmes rangées (0..16)
  reelX: number[]
  reelY: number[] // centres des 5 symboles d'un rouleau, à l'arrêt
  credit: number[] // x des 4 chiffres, poids fort d'abord
  payout: number[]
  digitY: number
  fairies: { x: number; y: number }[] // les deux Mélofées (la seconde est retournée)
  fairyAnims: AnimFrame[][] // repos, rouleaux lancés, gain, perdu
}

export interface KantoSlotMeta {
  rules: KantoSlotRules
  machines: number[] // table de tirage de la chance (GetRandomSlotMachineId)
  se: KantoSlotSounds
  texts: KantoSlotTexts
  gfx: KantoSlotGfx
}

export interface KantoSlotPayload {
  meta: KantoSlotMeta
  images: { symbols: string; digits: string; fairy: string; help: string }
  coins: number
}
