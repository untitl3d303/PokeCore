// Scène d'un combat DS (écran 256 x 192) : quel décor, quelles plateformes, et où chaque chose se pose.
// Tout est pur : l'en-tête de zone, la case sous le héros, l'heure et le genre de combat suffisent.
import { DS_SWAMP_GRASS } from './sinnohField'

export const SCREEN = { width: 256, height: 192 } as const

/** Fonds de combat, dans l'ordre du jeu (numéro = champ de l'en-tête de zone et rang dans l'archive). */
export const BATTLE_BG = [
  'plaine', 'eau', 'ville', 'foret', 'montagne', 'neige', 'interieur1', 'interieur2', 'interieur3',
  'grotte1', 'grotte2', 'grotte3', 'aaron', 'terry', 'adrien', 'lucio', 'maitre', 'distorsion',
  'tour', 'usine', 'roulette', 'chateau', 'salle'
] as const

/** Plateformes, dans l'ordre du jeu. */
export const BATTLE_GROUND = [
  'chemin', 'sable', 'herbe', 'flaque', 'montagne', 'grotte', 'neige', 'eau', 'glace', 'batiment', 'marais', 'pont',
  'aaron', 'terry', 'adrien', 'lucio', 'maitre', 'distorsion', 'tour', 'usine', 'roulette', 'chateau', 'salle', 'giratina'
] as const

export type BattleBgName = (typeof BATTLE_BG)[number]
export type BattleGroundName = (typeof BATTLE_GROUND)[number]
export const bgId = (n: BattleBgName): number => BATTLE_BG.indexOf(n)
export const groundId = (n: BattleGroundName): number => BATTLE_GROUND.indexOf(n)

/** Plateforme d'un fond quand la case sous le héros ne dit rien. */
const GROUND_OF_BG: readonly BattleGroundName[] = [
  'chemin', 'eau', 'batiment', 'herbe', 'montagne', 'neige', 'batiment', 'batiment', 'batiment', 'grotte', 'grotte', 'grotte',
  'aaron', 'terry', 'adrien', 'lucio', 'maitre', 'distorsion', 'tour', 'usine', 'roulette', 'chateau', 'salle'
]

const SURFABLE = new Set([0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x19, 0x22, 0x2a, 0x50, 0x51, 0x52, 0x53, 0x73, 0x78, 0x7c])

/** Plateforme imposée par la case (octet « comportement » du terrain), dans l'ordre où le jeu teste. */
export function groundOfTile(behavior: number): BattleGroundName | null {
  if (behavior === 0x20) return 'glace'
  if (behavior === 0x02 || behavior === 0x03 || behavior === 0x103 || behavior === DS_SWAMP_GRASS) return 'herbe' // 0x103 : très hautes herbes, numéro de la carte
  if (behavior === 0x21) return 'sable'
  if ((behavior >= 0xa1 && behavior <= 0xa3) || behavior === 0xa8) return 'neige'
  if (behavior >= 0xa4 && behavior <= 0xa7) return 'marais'
  if (behavior === 0x08) return 'grotte'
  return SURFABLE.has(behavior) ? 'eau' : null
}

/** Champ « fond de combat » des drapeaux d'un en-tête de zone (bits 7 à 11). */
export const zoneBattleBg = (zoneFlags: number): number => (zoneFlags >> 7) & 31

/** Moment des couleurs : 0 jour (4 h à 17 h), 1 soir (17 h à 20 h), 2 nuit. Seuls les fonds 0 à 5 changent. */
export function timeOfBg(bg: number, hour: number): 0 | 1 | 2 {
  if (bg > bgId('neige')) return 0
  return hour >= 4 && hour < 17 ? 0 : hour >= 17 && hour < 20 ? 1 : 2
}

export interface SceneQuery {
  /** Fond prévu par l'en-tête de zone (zoneBattleBg). */
  zoneBg: number
  /** Comportement de la case du héros. */
  tile: number
  surfing?: boolean
  hour: number
  /** Cas écrits par le scénario : arbre à miel, Giratina, pêche, salle de combat (échange, centre...). */
  event?: 'miel' | 'giratina' | 'peche' | 'salle'
}

export interface SceneChoice {
  bg: number
  ground: number
  time: 0 | 1 | 2
}

export function chooseBattleScene(q: SceneQuery): SceneChoice {
  let bg = q.zoneBg >= 0 && q.zoneBg < BATTLE_BG.length ? q.zoneBg : 0
  if (q.surfing) bg = bgId('eau')
  if (q.event === 'miel') bg = bgId('plaine')
  if (q.event === 'salle') bg = bgId('interieur1')
  let ground: BattleGroundName = groundOfTile(q.tile) ?? GROUND_OF_BG[bg]
  if (q.event === 'miel') ground = 'chemin'
  if (q.event === 'salle') ground = 'batiment'
  if (q.event === 'peche') ground = 'eau'
  if (q.event === 'giratina') ground = 'giratina'
  return { bg, ground: groundId(ground), time: timeOfBg(bg, q.hour) }
}

// ----- Places -----

export interface Point {
  x: number
  y: number
}

/** Une place : 0 seul, ou 0 et 1 en combat double (0 = le premier). */
export type Slot = 'solo' | 0 | 1
export type Side = 'player' | 'enemy'

/** Centre des plateformes une fois arrivées. Image : voir gen4BattleBg (x, y = coin par rapport à ce centre). */
export const PLATFORM: Record<Side, Point> = { player: { x: 64, y: 136 }, enemy: { x: 192, y: 88 } }
/** Centre des plateformes avant le glissement. */
export const PLATFORM_START: Record<Side, Point> = { player: { x: 336, y: 136 }, enemy: { x: -80, y: 88 } }

const MONS: Record<Side, Record<'solo' | 0 | 1, Point>> = {
  player: { solo: { x: 64, y: 112 }, 0: { x: 40, y: 112 }, 1: { x: 80, y: 120 } },
  enemy: { solo: { x: 192, y: 50 }, 0: { x: 216, y: 50 }, 1: { x: 176, y: 42 } }
}

export interface MonShape {
  /** Décalage vertical de l'espèce (fichier des hauteurs, propre à chaque face). */
  yOffset: number
  /** Altitude de l'espèce (adversaire seulement). */
  height?: number
  /** Décalage horizontal de l'ombre (adversaire seulement). */
  shadowX?: number
}

/** Coin haut gauche de l'image 80 x 80 d'une créature, et centre de son ombre 64 x 16 (adversaire seul). */
export function monPlace(side: Side, slot: Slot, shape: MonShape): { x: number; y: number; shadow?: Point } {
  const p = MONS[side][slot]
  const height = side === 'enemy' ? (shape.height ?? 0) : 0
  return {
    x: p.x - 40,
    y: p.y + shape.yOffset - height - 40,
    shadow: side === 'enemy' ? { x: p.x + (shape.shadowX ?? 0), y: p.y + 36 } : undefined
  }
}

/**
 * Centre d'un dresseur (sa pose est repérée par rapport à ce point). Un seul dresseur par camp, même en
 * combat double, prend la place « solo » ; les places 0 et 1 sont pour deux dresseurs dans le même camp.
 */
export const trainerPlace = (side: Side, slot: Slot): Point => ({ ...MONS[side][slot] })

/** Où le dresseur revient en fin de combat : départ hors écran puis arrivée, 5 pixels par image. */
export const trainerReturn = (side: Side): { from: Point; to: Point } => ({
  from: { x: side === 'enemy' ? 336 : -80, y: MONS[side].solo.y },
  to: { x: side === 'enemy' ? 224 : 32, y: MONS[side].solo.y }
})
