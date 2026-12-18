// Roulette de la salle de jeux (Émeraude) : données lues dans la ROM du joueur (src/main/gbaRoulette*.ts), écrites dans
// le cache (roulette.json + roulette-*.png). Types seulement : la logique (B4c-2b) et l'écran (B4c-2c) viennent après.

export const ROULETTE_COLORS = 3 // lignes de la grille (orange, vert, violet)
export const ROULETTE_COLUMNS = 4 // colonnes (Obalie, Azurill, Skitty, Makuhita)
export const ROULETTE_SLOTS = 12 // cases de la roue (3 x 4)
export const ROULETTE_BALLS = 6 // billes par manche

// Cases de la roue : numéro de case de la grille (6 + ligne * 5 + colonne : orange 6..9, vert 11..14, violet 16..19) et drapeau.
export interface RouletteSlot {
  square: number // case de la grille de mise (1re = 6)
  flag: number // bit de la case dans hitFlags (1 << square)
}

// Une sélection de la grille de mise (0 = aucune, 1..4 colonnes, 5/10/15 lignes, 6..9 11..14 16..19 cases).
export interface RouletteSelection {
  iconSprite: number // décalage du sprite d'icône (0xFF : aucun)
  baseMultiplier: number // 4 = colonne, 3 = ligne, 12 = case
  x: number // coin haut gauche du cadre dans la carte du fond (cases de 8 px)
  y: number
  tilemapOffset: number // segment du cadre dans la carte de la grille (3 x 3 cases à partir de 208)
  flag: number
  inSelection: number // cases couvertes (masque de bits)
  flash: number // couleurs de la roue qui clignotent (masque de bits)
}

// Paramètres d'une des 2 tables (gauche : mise 1 ; droite : mise 3).
export interface RouletteTable {
  minBet: number
  randDistanceHigh: number
  randDistanceLow: number
  wheelSpeed: number
  wheelDelay: number
  shroomish: { startAngle: number; dropAngle: number; fallSlowdown: number }
  taillow: { baseDropDelay: number; rightStartAngle: number; leftStartAngle: number }
  ballSpeed: number
  baseTravelDist: number
  var1C: number // réel 32 bits
}

// Clignotement d'une palette (roue : 12 couleurs + bord extérieur ; icônes : 3 lignes).
export interface RouletteFlash {
  color: number // couleur GBA visée (0x8000 : couleur déjà présente)
  paletteOffset: number // numéro de couleur dans la palette de la puce (fonds 0..255, sprites 256..511)
  numColors: number
  delay: number
  numFadeCycles: number
}

export interface RouletteRules {
  tableMinBets: number[] // [gauche, droite, gauche promo, droite promo]
  tables: RouletteTable[]
  slots: RouletteSlot[] // 12 cases de la roue, dans l'ordre autour de la roue
  selections: RouletteSelection[] // 20 (index = numéro de sélection)
  multipliers: number[] // [0, x, y, z, case] : 3 / 4 / 6 / 12 selon les touches précédentes
  flashColors: RouletteFlash[] // 13 (12 cases + bord)
  flashIcons: RouletteFlash[] // 3 (lignes)
}

export interface RouletteTexts {
  minBet: string // contient {STR1}
  notEnough: string
  special: string
  controls: string
  hit: string
  jackpot: string
  nothing: string
  won: string // contient {STR1}
  noCoins: string
  keepPlaying: string
  cleared: string
  noCase: string
  caseFull: string
}

// Un gabarit de sprite (SpriteTemplate) et ses images.
export interface RouletteAnimFrame {
  img: number // numéro de tuile dans la feuille
  dur: number // images vidéo (0 : fin sans attente)
  hFlip: boolean
  vFlip: boolean
}
export interface RouletteTemplate {
  role: string // rôle (ordre du jeu) : voir ROULETTE_TEMPLATE_ROLES
  tileTag: number
  palTag: number
  w: number
  h: number
  priority: number
  affine: number // 0 normal, 1 matrice, 3 matrice double taille
  anims: RouletteAnimFrame[][] // séquences (boucles et sauts : voir loops)
  loops: ({ type: 'loop' | 'jump'; value: number } | null)[] // dernière commande de chaque séquence
  cells: Record<number, { x: number; y: number }> // img -> position dans roulette-sprites.png
}
export const ROULETTE_TEMPLATE_ROLES = [
  'pokeHeader', 'pokeHeader', 'pokeHeader', 'pokeHeader',
  'colorHeader', 'colorHeader', 'colorHeader',
  'gridIcon', 'gridIcon', 'gridIcon', 'gridIcon',
  'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon',
  'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon', 'wheelIcon',
  'credit', 'creditDigit', 'multiplier', 'ballCounter', 'cursor', 'ball', 'wheelCenter',
  'shroomish', 'taillow', 'shroomishShadow', 'shroomishShadow', 'taillowShadow'
] as const

// Sprite créé par l'écran à l'ouverture (ordre de création = ordre des numéros de sprite du jeu).
export interface RouletteSprite {
  tpl: number // index dans templates
  x: number
  y: number
  sub: number // sous-priorité
}

export interface RouletteBg {
  tiles: string // base64
  map: string // base64 : carte du fond (roue : 32x32 octets ; grille : 32x32 demi-mots)
}

export interface RouletteMeta {
  rules: RouletteRules
  texts: RouletteTexts
  textBox: { left: number; top: number; width: number; height: number; palette: number }
  bgPriority: number[] // fond 0 (texte), 1 (grille), 2 (roue)
  bgPal: number[] // 256 couleurs GBA des fonds (banques 0..13 chargées ; 0 = fond de l'écran)
  tableColors: number[] // couleur du fond selon la table (gauche : rouge, droite : verte)
  tableColorSlots: number[] // numéros de couleur des fonds où l écrire (0 et la couleur de fond de la roue) ; bgPal est livrée avec la table de gauche
  wheel: RouletteBg & { center: { x: number; y: number }; screen: { x: number; y: number } }
  grid: RouletteBg & { tilemap: string; selectionOrigin: { x: number; y: number; w: number; h: number } }
  spritePal: Record<number, number[]> // étiquette de palette -> 16 couleurs GBA
  palOrder: number[] // étiquettes dans l'ordre de chargement (numéro de palette de sprite)
  sheets: Record<number, string> // étiquette de feuille -> tuiles 4 bits (base64)
  templates: RouletteTemplate[]
  sprites: RouletteSprite[]
  coordOffset: { x: number; y: number } // décalage des sprites « coordOffset » (roue décalée à gauche)
}

// Fichiers du cache : roulette.json, roulette-wheel.png (roue 256x256), roulette-grid.png (écran de la grille 240x160),
// roulette-sprites.png (toutes les images des sprites, positions dans templates[].cells).

// Ce que l'écran reçoit du processus principal : données du cache, image des sprites (data URL), jetons, équipe, sons connus.
export interface RoulettePayload {
  meta: RouletteMeta
  sprites: string // data URL de roulette-sprites.png
  coins: number
  hasShroomish: boolean // espèces de l'équipe qui aident la bille (ids Showdown)
  hasTaillow: boolean
  // numéros de sons repris de la machine à sous (mêmes jingles dans la ROM) ; null si ses données manquent
  se: { bet: number; pin: number; jackpot: number; win: number } | null
}
