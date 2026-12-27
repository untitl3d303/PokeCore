// Habillage des combats et des dialogues d'une ROM DS de 4e génération : description des images et de leurs
// positions, en pixels de la console (écrans de 256x192). Les images sont lues dans la ROM (main/nds/gen4/gen4Ui).
import { hpColorRow, type FontData } from './battleUi'
import type { DsBattleMenus } from './dsMenus'

export interface Point {
  x: number
  y: number
}
export interface Rect extends Point {
  w: number
  h: number
}
/** Encre et ombre d'un texte ; `paper` : couleur des pixels de valeur 3 (contour des gros boutons), null = rien. */
export interface DsText {
  ink: string
  shadow: string
  paper: string | null
}

export const DS_SCREEN = { w: 256, h: 192 } as const

// Types, dans l'ordre des numéros du jeu (palettes des boutons d'attaque).
export const DS_TYPES = [
  'normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel',
  'mystery', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark'
] as const
export type DsType = (typeof DS_TYPES)[number]

export const DS_STATUS = ['par', 'frz', 'slp', 'psn', 'brn'] as const
export type DsStatus = (typeof DS_STATUS)[number]

// ---------------------------------------------------------------- cadres de PV

export type DsBoxKind = 'player' | 'foe' | 'playerDouble1' | 'playerDouble2' | 'foeDouble1' | 'foeDouble2'

export interface DsBoxLayout {
  screen: Point // coin du cadre (128x64) sur l'écran du haut
  name: Point // fenêtre du nom, 64x16, police système
  level: Point // symbole de sexe et « N. » : 16x16
  levelDigits: Point // chiffres 8x8, calés à gauche
  status: Point // icône de statut 24x8
  caught: Point | null // Ball « déjà capturé », 8x8 (absente s'il y a un statut)
  hp: Point // barre de PV : 6 tuiles
  hpCurrent: Point | null // 3 chiffres calés à droite (en double : à la place de la barre)
  hpMax: Point | null // chiffres calés à gauche ; en double, barre oblique (DS_PART.slash) 8 pixels avant
  exp: Point | null // barre d'expérience : 12 tuiles
}

const solo = { levelDigits: { x: 104, y: 20 } }
export const DS_BOXES: Record<DsBoxKind, DsBoxLayout> = {
  player: { screen: { x: 128, y: 84 }, name: { x: 24, y: 16 }, level: { x: 88, y: 16 }, levelDigits: solo.levelDigits, status: { x: 32, y: 32 }, caught: null, hp: { x: 72, y: 32 }, hpCurrent: { x: 64, y: 40 }, hpMax: { x: 96, y: 40 }, exp: { x: 24, y: 48 } },
  foe: { screen: { x: -6, y: 8 }, name: { x: 8, y: 16 }, level: { x: 72, y: 16 }, levelDigits: { x: 88, y: 20 }, status: { x: 16, y: 32 }, caught: { x: 8, y: 32 }, hp: { x: 56, y: 32 }, hpCurrent: null, hpMax: null, exp: null },
  playerDouble1: { screen: { x: 128, y: 75 }, name: { x: 16, y: 16 }, level: { x: 80, y: 16 }, levelDigits: { x: 96, y: 20 }, status: { x: 24, y: 32 }, caught: null, hp: { x: 64, y: 32 }, hpCurrent: { x: 64, y: 32 }, hpMax: { x: 96, y: 32 }, exp: null },
  playerDouble2: { screen: { x: 134, y: 104 }, name: { x: 16, y: 16 }, level: { x: 80, y: 16 }, levelDigits: { x: 96, y: 20 }, status: { x: 24, y: 32 }, caught: null, hp: { x: 64, y: 32 }, hpCurrent: { x: 64, y: 32 }, hpMax: { x: 96, y: 32 }, exp: null },
  foeDouble1: { screen: { x: 0, y: -12 }, name: { x: 8, y: 16 }, level: { x: 72, y: 16 }, levelDigits: { x: 88, y: 20 }, status: { x: 16, y: 32 }, caught: { x: 8, y: 32 }, hp: { x: 56, y: 32 }, hpCurrent: null, hpMax: null, exp: null },
  foeDouble2: { screen: { x: -6, y: 17 }, name: { x: 8, y: 16 }, level: { x: 72, y: 16 }, levelDigits: { x: 88, y: 20 }, status: { x: 16, y: 32 }, caught: { x: 8, y: 32 }, hp: { x: 56, y: 32 }, hpCurrent: null, hpMax: null, exp: null }
}

export const DS_HP_TILES = 6
export const DS_EXP_TILES = 12

// Numéros des tuiles dans la bande des morceaux (624x8, tuile n en x = n*8).
export const DS_PART = {
  hpFill: [2, 11, 20], // verte, jaune, rouge ; +0 à +8 pixels
  expFill: 29, // +0 à +8
  status: { par: 41, frz: 44, slp: 47, psn: 50, brn: 53 } as Record<DsStatus, number>, // 3 tuiles
  caught: 59,
  genderTop: { F: 60, M: 62, none: 64 }, // 2 tuiles
  genderBottom: { F: 72, M: 74, none: 76 }, // 2 tuiles
  slash: 69
} as const

/** Tuiles (haut puis bas) du symbole « sexe + N. ». */
export function levelTiles(gender: 'M' | 'F' | 'none'): { top: number; bottom: number } {
  return { top: DS_PART.genderTop[gender], bottom: DS_PART.genderBottom[gender] }
}

/** Tuiles d'une barre : numéro dans la bande pour chacune des `cells` cases. */
export function gaugeTiles(first: number, pixels: number, cells: number): number[] {
  return Array.from({ length: cells }, (_, i) => first + Math.max(0, Math.min(8, pixels - i * 8)))
}

export function hpTiles(hp: number, max: number): number[] {
  const total = DS_HP_TILES * 8
  const pixels = max > 0 && hp > 0 ? Math.min(total, Math.max(1, Math.floor((hp * total) / max))) : 0
  return gaugeTiles(DS_PART.hpFill[hpColorRow(pixels, total) - 1], pixels, DS_HP_TILES)
}

// Chiffres : tuile n de la bande des chiffres = chiffre n ; puis la barre oblique et le « N. » (2 tuiles).
export const DS_DIGIT = { slash: 10, level: 11 } as const

// ---------------------------------------------------------------- boîtes de dialogue et menus

export const DS_DIALOG = {
  box: { x: 0, y: 144, w: 256, h: 48 },
  text: { x: 16, y: 8 }, // dans la boîte
  lineHeight: 16,
  textWidth: 216,
  arrow: { x: 240, y: 24 }, // flèche « suite » 16x16, dans la boîte
  slices: { left: 16, stretch: 8, right: 24 } // découpe pour changer la largeur
} as const

export const DS_MENU = {
  frame: 8, // épaisseur du cadre des menus
  lineHeight: 16,
  cursor: { w: 8, h: 16 }
} as const

// ---------------------------------------------------------------- écran du bas du combat

export const DS_ACTION = {
  fight: { x: 16, y: 32, w: 224, h: 96 },
  bag: { x: 0, y: 136, w: 80, h: 56 },
  run: { x: 88, y: 144, w: 80, h: 48 },
  team: { x: 176, y: 136, w: 80, h: 56 }
} as const
/** Centre (x) et haut (y) des libellés des boutons du menu principal, sur l'écran du bas. */
export const DS_ACTION_LABELS = { fight: { x: 128, y: 76 }, bag: { x: 40, y: 162 }, run: { x: 128, y: 170 }, team: { x: 216, y: 162 } } as const

export const DS_MOVE_SLOTS: Rect[] = [
  { x: 0, y: 16, w: 128, h: 64 },
  { x: 128, y: 16, w: 128, h: 64 },
  { x: 0, y: 80, w: 128, h: 64 },
  { x: 128, y: 80, w: 128, h: 64 }
]
export const DS_CANCEL: Rect = { x: 8, y: 144, w: 240, h: 48 }
export const DS_CANCEL_LABEL = { x: 128, y: 170 } as const
/** Dans un bouton d'attaque : nom centré, icône de type (32x16), « PP » et le compte (police système). */
export const DS_MOVE = {
  name: { x: 64, y: 22 },
  type: { x: 16, y: 38 },
  ppLabel: { x: 59, y: 38 },
  ppCount: { x: 76, y: 38 }
} as const

export const DS_YES_NO = { yes: { x: 0, y: 32, w: 256, h: 64 }, no: { x: 0, y: 104, w: 256, h: 64 }, yesLabel: { x: 128, y: 60 }, noLabel: { x: 128, y: 132 } } as const

/** Choix de la cible : adversaire de gauche, de droite, allié de gauche, de droite. */
export const DS_TARGETS: Rect[] = [
  { x: 136, y: 0, w: 120, h: 72 },
  { x: 0, y: 0, w: 120, h: 72 },
  { x: 0, y: 80, w: 120, h: 64 },
  { x: 136, y: 80, w: 120, h: 64 }
]

/** Couleur des PP selon ce qu'il en reste : 'full', 'half', 'low', 'empty'. */
export function ppTone(pp: number, max: number): 'full' | 'half' | 'low' | 'empty' {
  if (pp <= 0) return 'empty'
  if (pp >= max) return 'full'
  if (max <= 2) return 'low'
  if (max <= 7) return pp === 1 ? 'low' : pp === 2 ? 'half' : 'full'
  return pp <= max >> 2 ? 'low' : pp <= max >> 1 ? 'half' : 'full'
}

// ---------------------------------------------------------------- équipe et Sac en combat

export const DS_PARTY_SLOTS: Rect[] = [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 2) * 128, y: (i >> 1) * 48 + (i % 2) * 8, w: 128, h: 48 }))
export const DS_PARTY_CANCEL: Rect = { x: 216, y: 152, w: 40, h: 40 }
/** Dans une case d'équipier. */
export const DS_PARTY = {
  icon: { x: 0, y: 0 }, // 32x32
  name: { x: 32, y: 8 }, // police des boutons
  genderRight: 120, // le symbole de sexe finit ici
  status: { x: 16, y: 36 }, // 24x8, à la place du niveau
  level: { x: 8, y: 32 }, // « N. » (2 tuiles) puis les chiffres 16 pixels plus loin
  hpBar: { x: 64, y: 25, w: 48 }, // 4 lignes : bord, cœur, cœur, bord
  hpCurrent: { x: 56, y: 32 }, // 3 chiffres calés à droite, puis la barre oblique en 80 et le maximum en 88
  slash: { x: 80, y: 32 },
  hpMax: { x: 88, y: 32 }
} as const

export const DS_POCKETS = ['hp', 'status', 'balls', 'battle'] as const
export type DsPocket = (typeof DS_POCKETS)[number]

export const DS_BAG_POCKETS: Record<DsPocket, Rect> = {
  hp: { x: 0, y: 8, w: 128, h: 72 },
  status: { x: 0, y: 80, w: 128, h: 72 },
  balls: { x: 128, y: 8, w: 128, h: 72 },
  battle: { x: 128, y: 80, w: 128, h: 72 }
}
/** Haut de chaque ligne du titre d'une poche, dans son bouton (texte centré sur la largeur). */
export const DS_BAG_TITLE_LINES: Record<DsPocket, number[]> = { hp: [32, 48], status: [32, 48], balls: [40], battle: [40] }
export const DS_BAG_ITEMS: Rect[] = [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 2) * 128, y: 8 + (i >> 1) * 48, w: 128, h: 48 }))
/** Dans un bouton d'objet : nom centré sur la zone, icône 32x32, quantité (police système). */
export const DS_BAG_ITEM = { name: { x: 8, w: 112, y: 8 }, icon: { x: 28, y: 21 }, amount: { x: 64, y: 28 } } as const
export const DS_BAG_PREV: Rect = { x: 0, y: 152, w: 40, h: 40 }
export const DS_BAG_NEXT: Rect = { x: 40, y: 152, w: 40, h: 40 }
export const DS_BAG_LAST: Rect = { x: 0, y: 152, w: 208, h: 40 }
export const DS_BAG_CANCEL: Rect = { x: 216, y: 152, w: 40, h: 40 }

// ---------------------------------------------------------------- tout l'habillage

/** `I` : une image (PNG en data URL côté interface). */
export interface DsUi<I = string> {
  health: {
    boxes: Record<DsBoxKind, I> // 128x64
    parts: I // 624x8 : jauges, statuts, sexe, Ball capturée
    digits: I // chiffres des niveaux et des PV (fond transparent)
    partyDigits: I // les mêmes aux couleurs de l'écran d'équipe
    name: DsText
    tray: { player: I[]; foe: I[]; bar: I } // résumé d'équipe : balls [vide, normale, statut, K.O.] et barre
  }
  types: Record<DsType, I> // étiquettes 32x16
  fonts: {
    system: FontData // format des polices GBA (indices de gameCode), glyphes 16x16
    message: FontData
    subscreen: FontData // garde les pixels de valeur 3
    dialog: DsText
    ancient?: FontData // Unys : écriture des inscriptions anciennes
  }
  frames: {
    messages: I[] // 20 boîtes 256x48 ; la première est celle par défaut
    arrows: I[][] // pour chaque boîte, les 3 images de la flèche « suite »
    menu: I // 24x24 : cadre des menus, 3x3 tuiles à étirer
    menuFill: string
    cursor: I // 8x16
  }
  action: {
    screen: I; fight: I; bag: I; run: I; team: I; labels: Record<'fight' | 'bag' | 'run' | 'team', DsText>
    chips: Record<'fight' | 'bag' | 'run' | 'team', I> // même forme pour les quatre
    cursor: I[] // quatre coins 16x16 du curseur de choix : haut gauche, haut droit, bas gauche, bas droit
  }
  moves: { screen: I; buttons: Record<DsType, I[]>; emptyButton: I; name: DsText; pp: Record<'full' | 'half' | 'low' | 'empty', DsText>; cancel: DsText }
  yesNo: { screen: I; yes: DsText; no: DsText }
  targets: { screen: I }
  party: {
    background: I // 256x192
    buttons: Record<'active' | 'activeKo' | 'bench' | 'benchKo' | 'empty', I> // 128x48
    cancel: I
    name: DsText
    male: DsText
    female: DsText
    hpBar: { core: string; edge: string }[] // vert, jaune, rouge
  }
  bag: {
    menu: I // 256x192 avec les quatre poches
    list: I // fond de la liste d'objets
    pockets: Record<DsPocket, I>
    items: Record<DsPocket, I>
    emptyItem: I
    prev: I
    next: I
    cancel: I
    last: I
    title: DsText
    name: DsText
    amount: DsText
  }
  menus: DsBattleMenus<I>
  // Unys (main/nds/gen5/gen5Ui). `socle` : pas d'écrans au format de Platine (ceux d'Unys sont à part, champ `unys`).
  socle?: true
  dialogAt?: { text: Point; textWidth: number; arrow: Point } // place du texte dans la boîte, si elle diffère
  signs?: { image: I; ink: string; shadow: string }[] // panneaux, par style
  dark?: { fill: string; text: DsText } // fenêtres sombres (argent)
}
