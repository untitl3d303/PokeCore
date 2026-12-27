import { ACCENTS, SYMBOLS } from './gbaChars'
import { HUD_KANTO } from './romHud'

// Police du jeu : largeur de chaque caractère et glyphes de 8x16 pixels (valeurs 0 à 3 : 1 = encre, 2 = ombre).
export interface FontData {
  widths: number[]
  glyphs: string[]
  extra?: Record<string, number> // caractères sans code GBA : leur case après les 256 premières (polices DS)
}

/** Case d'un caractère dans une police : la sienne propre, sinon son code GBA. */
export const fontCode = (font: FontData, ch: string): number => font.extra?.[ch] ?? gameCode(ch)

// Décalage vertical des sprites de combat, par numéro d'espèce.
export interface MonCoords {
  front: number[]
  back: number[]
  unown?: { front: number[]; back: number[] } // Zarbi : par lettre
}

// Images de l'interface de combat lues dans la ROM (données PNG) et police du jeu.
export interface BattleUi {
  player: string // cadre de PV du joueur (128x64)
  foe: string // cadre de PV de l'adversaire (128x32)
  balls: string | null // 48x192 : 12 balles x 3 images de 16x16 (fermée, ouverte, couvercle) ; Unys : cases de 32x32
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
  menu?: string | null // 24x24 : cadre des menus (OUI/NON, choix), 3x3 tuiles à étirer
  caught?: string | null // 8x8 : Ball « espèce déjà capturée » du cadre ennemi (combats sauvages)
  playerDouble?: string | null // 128x32 : cadre de PV du joueur en combat double (Émeraude)
  foeDouble?: string | null // 128x32 : cadre adverse en combat double (Émeraude)
  fontNarrow?: FontData | null // police étroite (Émeraude)
  arrow?: string | null // 8x16 : flèche « la suite » de la boîte de dialogue (Émeraude)
  game?: string // jeu de la ROM des images : places et couleurs dans romHud
}

// Tailles des barres (tuiles de 8 pixels), communes aux jeux ; leurs places sont dans romHud.
export const UI = {
  barTiles: 6,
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

// Codes de caractères du jeu (inverse de la table des textes : accents, « … », guillemets...).
const CODES: Record<string, number> = {}
for (const t of [SYMBOLS, ACCENTS]) for (const [k, v] of Object.entries(t)) if (v.length === 1 && CODES[v] === undefined) CODES[v] = Number(k)
Object.assign(CODES, { '▶': 0xef, "'": 0xb4, '’': 0xb4, '‘': 0xb3, '“': 0xb1, '”': 0xb2, '«': 0xb1, '»': 0xb2, '$': 0xb7, ' ': 0x00 })

export function gameCode(ch: string): number {
  if (CODES[ch] !== undefined) return CODES[ch]
  if (ch >= '0' && ch <= '9') return 0xa1 + ch.charCodeAt(0) - 48
  if (ch >= 'A' && ch <= 'Z') return 0xbb + ch.charCodeAt(0) - 65
  if (ch >= 'a' && ch <= 'z') return 0xd5 + ch.charCodeAt(0) - 97
  const c = ch.normalize('NFD')[0] ?? ' ' // accent absent de la police : lettre de base
  return c !== ch ? gameCode(c) : 0
}

export function textWidth(font: FontData, text: string): number {
  let w = 0
  for (const ch of text) w += font.widths[fontCode(font, ch)] ?? 0
  return w
}

// Ligne du nom dans le cadre de PV : niveau calé à droite (comme dans le jeu, « N.100 » commence à levelX), et nom
// resserré seulement s'il toucherait le niveau (noms de plus de 10 lettres, ou niveau 100).
export function nameLine(
  font: FontData,
  name: string,
  gender: string,
  prefix: string,
  level: number,
  at: { nameX: number; levelX: number } = HUD_KANTO.health.player
): { levelX: number; squeeze: number } {
  const end = at.levelX + textWidth(font, prefix + '100')
  const levelX = Math.max(at.levelX, end - textWidth(font, prefix + level))
  const room = levelX - 1 - at.nameX - textWidth(font, gender)
  const width = textWidth(font, name)
  return { levelX, squeeze: width > room ? room / width : 1 }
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
