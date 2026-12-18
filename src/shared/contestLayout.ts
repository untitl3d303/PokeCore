// Concours (Émeraude) : forme de l'écran (numéros de tuiles des images, positions en pixels et en cases).
// Ce sont des constantes de mise en page du jeu (rangement des images lues dans la ROM) ; les images elles-mêmes viennent de la ROM
// (src/main/gbaContestGfx.ts) et les numéros ont été contrôlés sur les deux ROM (sonde scripts/contest-frames.png).
export const BANK_BASE = 5 // les 4 cadres des concurrents utilisent les palettes 5 à 8 du fond
export const PANEL_ROWS = 5 // cases de hauteur d'un cadre de concurrent
export const MAP_W = 32 // grille 32 x 64 (écran principal en haut, choix des attaques en bas)
export const MAP_H = 64
export const SELECT_SCROLL = 160 // défilement vertical du fond pendant le choix des attaques

// Tuiles de l'image d'interface (numéro de tuile ; la palette est donnée à part)
export const TILE = {
  heartRed: 0x12,
  heartBlack: 0x14,
  heartEmptyAppeal: 0x35,
  heartEmptyJam: 0x36,
  star: 0x34,
  arrow: 55, // flèche de choix (2 x 2 tuiles qui se suivent)
  blank: 11,
  statusWave: 0x84, // nerveux
  statusX: 0x86, // saute son tour
  statusCircle: 0x80,
  statusSwirl: 0x88
} as const
export const CATEGORY_TILE = [0x40, 0x45, 0x4a, 0x6a, 0x8a] // image de la catégorie (5 x 2 tuiles : la 2e ligne est 16 tuiles plus loin)
export const MOVE_HEARTS = 8

// Positions (pixels du centre pour les sprites, cases pour le fond)
export const POS = {
  judge: [112, 36],
  bubble: [96, 10],
  applause: [30, 44],
  sliderX: 180,
  nextTurnX: 204,
  mon: [112, 84], // monstre sur scène (centre de l'image 64 x 64)
  namesX: 18, // colonne (cases) des fenêtres de noms
  heartsX: 22, // colonne du premier cœur
  starsX: 19,
  statusX: 20
} as const
export const SLIDER_MAX = 56
export const slotY = (position: number): number => 36 + position * 40 // curseur « tour suivant » et cœur du jauge d'un cadre

// Tuiles de symboles du juge (suite de 7 images de 4 tuiles)
export const SYMBOL = { swirl: 0, one: 1, two: 2, first: 3, last: 4, question: 5, star: 6 } as const

// Numéros de chansons utilisés par l'écran : vérifiés dans le code de la ROM (voir gbaContestGfx : seuls ceux qu'on y retrouve sont gardés)
export const CONTEST_SE_NUMBERS = { select: 5, boo: 22, success: 31, failure: 32, lose: 38, warp: 45, expMax: 91, heart: 96, curtainUp: 97, curtainDown: 98, icon: 99, iconClear: 100, turn: 101, bell: 195 } as const
export type ContestSeKey = keyof typeof CONTEST_SE_NUMBERS
export type ContestSe = Partial<Record<ContestSeKey, number>>
