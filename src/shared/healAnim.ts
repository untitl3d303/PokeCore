// Machine de soin du Centre de soins : chronologie (testée). Chiffres lus dans le code de la ROM FR
// (effet de champ n°25, fonctions vers 0x8083BB0 à 0x80842B0) ; à recontrôler pour une ROM USA.
//   - les Balls se posent une à une toutes les 25 images (60 par seconde), à (93,36) de l'écran + décalages ci-dessous ;
//   - 32 images plus tard, l'écran (en 128,24, caché jusque-là) s'anime et les balles clignotent : 12 phases de 8 images (3 tours de 4) ;
//   - puis 3 phases de 8 images où le clignotement s'éteint, puis 30 images de calme. (Le jeu attend ensuite la fin
//     de la fanfare de soin ; sans son, on ne l'attend pas.)
// Les positions sont celles de l'écran GBA 240x160, où la case du joueur est toujours en (112,72) (caméra : la carte est
// remontée de 32+8 px, case du joueur à 7 cases du coin) : on les convertit en positions de carte à partir de la case du joueur.
export const HEAL_SCREEN = { playerX: 112, playerY: 72, ballX: 93, ballY: 36, monitorX: 128, monitorY: 24 }
export const BALL_OFFSETS: [number, number][] = [
  [0, 0],
  [6, 0],
  [0, 4],
  [6, 4],
  [0, 8],
  [6, 8]
]
export const PLACE_TICKS = 25
export const WAIT_TICKS = 32
export const PHASE_TICKS = 8
export const FLASH_PHASES = 12
export const DIM_PHASES = 3
export const REST_TICKS = 30
export const TICK_MS = 1000 / 60

// Couleurs de la palette des balles qui clignotent (numéros dans la palette de 16) et intensité par phase (0 = couleur d'origine).
export const GLOW_COLORS = [8, 6, 2, 5, 3]
export const GLOW_LEVELS = [16, 12, 8, 0]
// Décalage de phase de chaque couleur pendant le clignotement (la lumière « tourne » sur la machine).
export const GLOW_SHIFT = [3, 2, 1, 0, 0]

// Variantes de palette dessinées dans la feuille : 0 = d'origine, 1..4 = clignotement phase 0..3, 5..7 = extinction étapes 0..2.
export const VARIANTS = 8

export function ballsPlaced(n: number, t: number): number {
  return Math.min(n, Math.floor(t / PLACE_TICKS) + 1)
}

export function flashStart(n: number): number {
  return PLACE_TICKS * (Math.max(n, 1) - 1) + WAIT_TICKS
}

export function totalTicks(n: number): number {
  return flashStart(n) + (FLASH_PHASES + DIM_PHASES) * PHASE_TICKS + REST_TICKS
}

// Variante de palette à l'image t (0 si ni clignotement ni extinction).
export function glowVariant(n: number, t: number): number {
  const dt = t - flashStart(n)
  if (dt < 0) return 0
  const phase = Math.floor(dt / PHASE_TICKS)
  if (phase < FLASH_PHASES) return 1 + (phase & 3)
  if (phase < FLASH_PHASES + DIM_PHASES) return 5 + (phase - FLASH_PHASES)
  return 0
}

// Intensité (0 à 16) de la couleur `k` de GLOW_COLORS pour une variante de palette.
export function glowLevel(variant: number, k: number): number {
  if (variant >= 1 && variant <= 4) return GLOW_LEVELS[(variant - 1 + GLOW_SHIFT[k]) & 3]
  if (variant >= 5) return GLOW_LEVELS[variant - 5]
  return 0
}

// Écran de la machine (animation de la ROM, FR 0x3C62AC) : caché au repos ; au clignotement, images 1, 2, 3, 2, 1, 0
// (durées 5, 5, 7, 5, 5, 5) jouées 4 fois (boucle 3), puis il disparaît. -1 = caché.
const MON_SEQ: [number, number][] = [
  [1, 5],
  [2, 5],
  [3, 7],
  [2, 5],
  [1, 5],
  [0, 5]
]
const MON_PLAYS = 4
const FR_PLAYED: [number, number][] = Array.from({ length: MON_PLAYS }, () => MON_SEQ).flat()

export function monitorImage(n: number, t: number, seq: [number, number][] = FR_PLAYED): number {
  let dt = t - flashStart(n)
  if (dt < 0) return -1
  for (const [img, d] of seq) {
    if (dt < d) return img
    dt -= d
  }
  return -1
}

// Ce qui diffère d'un jeu à l'autre, lu dans la ROM (main/gbaHealFx) : place de l'écran et suite (image, durée) de son
// animation, boucles déroulées. Sans ces valeurs : celles de Rouge Feu.
export interface HealFxMeta {
  monitorX: number
  seq: [number, number][]
}

// Position (px de carte) d'un point de l'écran GBA, d'après la case du joueur (tx, ty).
export function screenToMap(sx: number, sy: number, tx: number, ty: number): { x: number; y: number } {
  return { x: tx * 16 + sx - HEAL_SCREEN.playerX, y: ty * 16 + sy - HEAL_SCREEN.playerY }
}

// Données de la feuille d'images : cellules de 136 px (balle 8x8 puis 4 images d'écran 32x16), une par variante de palette.
export interface HealFxInfo {
  pngBase64: string
  cell: number // largeur d'une variante
}
export const HEAL_CELL = 8 + 4 * 32
