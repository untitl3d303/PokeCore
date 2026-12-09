// Police du jeu : largeur de chaque caractère et glyphes de 8x16 pixels (valeurs 0 à 3 : 1 = encre, 2 = ombre).
export interface FontData {
  widths: number[]
  glyphs: string[]
}

// Décalage vertical des sprites de combat, par numéro d'espèce.
export interface MonCoords {
  front: number[]
  back: number[]
}

// Images de l'interface de combat lues dans la ROM (données PNG) et police du jeu.
export interface BattleUi {
  player: string // cadre de PV du joueur (128x64)
  foe: string // cadre de PV de l'adversaire (128x32)
  balls: string | null // 48x192 : 12 balles x 3 images de 16x16 (fermée, ouverte, couvercle)
  particles: string | null // 32x16 : traits, étoile, cercle, cœur, étincelles
  status: string // 120x8 : icônes de statut (poison, paralysie, sommeil, gel, brûlure)
  elements: string // 72x40 : étiquette PV, barres verte/jaune/rouge, barre d'expérience
  font: FontData | null
  fontNormal?: FontData | null // police des messages et menus (glyphes 16x16)
  textbox?: string | null // 240x144 : boîte de texte du combat, 3 dispositions de 240x48
  textboxPalette?: string[] | null // 32 couleurs de la boîte de texte
  tray?: string | null // 128x8 : barre du résumé d'équipe (combats de dresseurs)
  trayBalls?: string | null // 32x8 : balles du résumé (normale, vide, statut, K.O.)
  dialog?: string | null // 40x48 : cadre de la boîte de dialogue sur la carte (gauche 16, milieu 8 à étirer, droite 16)
  caught?: string | null // 8x8 : Ball « espèce déjà capturée » du cadre ennemi (combats sauvages)
}

// Géométrie en pixels de la console, mesurée sur les images de la ROM.
export const UI = {
  barX: 48, // la barre de PV : 6 tuiles de 8 pixels (le jeu la place 32 pixels après le bord gauche du cadre, + 16 pour « PV »)
  barY: 16,
  barTiles: 6,
  labelX: 32, // étiquette « PV »
  statusX: 24, // icône de statut (elle remplace l'étiquette)
  caughtX: 16, // Ball « déjà capturé » du cadre ennemi (même ligne que la barre ; le jeu l'efface s'il y a un statut)
  expX: 32, // la barre d'expérience : 8 tuiles
  expY: 32,
  expTiles: 8
} as const

// Nombre de pixels remplis (0 à total) ; au moins 1 tant qu'il reste des PV, comme dans le jeu.
export function filledPixels(value: number, max: number, total: number): number {
  if (max <= 0 || value <= 0) return 0
  return Math.min(total, Math.max(1, Math.floor((value * total) / max)))
}

// Pixels remplis dans la tuile numéro `tile` (0 à 8).
export function tileFill(pixels: number, tile: number): number {
  return Math.max(0, Math.min(8, pixels - tile * 8))
}

// Couleur de la barre : verte au-dessus de la moitié, jaune au-dessus du cinquième, sinon rouge.
export function hpColorRow(hp: number, max: number): 1 | 2 | 3 {
  if (hp * 2 > max) return 1
  if (hp * 5 > max) return 2
  return 3
}

// Codes de caractères du jeu pour les textes affichés dans le cadre de PV.
export function gameCode(ch: string): number {
  const special: Record<string, number> = { é: 0x1b, É: 0x06, '♂': 0xb5, '♀': 0xb6, '▶': 0xef, ':': 0xf0, "'": 0xb4, '’': 0xb4, '(': 0x5c, ')': 0x5d, ' ': 0x00 }
  if (special[ch] !== undefined) return special[ch]
  const c = ch.normalize('NFD')[0] ?? ' '
  if (c >= '0' && c <= '9') return 0xa1 + c.charCodeAt(0) - 48
  if (c >= 'A' && c <= 'Z') return 0xbb + c.charCodeAt(0) - 65
  if (c >= 'a' && c <= 'z') return 0xd5 + c.charCodeAt(0) - 97
  const others: Record<string, number> = { '/': 0xba, '.': 0xad, '-': 0xae, '!': 0xab, '?': 0xac, ',': 0xb8 }
  return others[c] ?? 0
}

export function textWidth(font: FontData, text: string): number {
  let w = 0
  for (const ch of text) w += font.widths[gameCode(ch)] ?? 0
  return w
}

// Ligne de chaque balle dans ui-balls.png (ordre du jeu), par identifiant Showdown.
export const BALL_SPRITE_ROW: Record<string, number> = {
  pokeball: 0,
  greatball: 1,
  safariball: 2,
  ultraball: 3,
  masterball: 4,
  netball: 5,
  diveball: 6,
  nestball: 7,
  repeatball: 8,
  timerball: 9,
  luxuryball: 10,
  premierball: 11
}
