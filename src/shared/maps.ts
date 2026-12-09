import type { DoorInfo } from './doorAnim'
import type { MapEvents } from './mapEvents'
import type { ScriptIR } from './scriptIr'

export const CACHE_VERSION = 96

// Durée d'une image des animations de décor (reconstituée : le jeu la règle par du code compilé, ~16 images à 60 Hz).
export const TILE_ANIM_MS = 267

// Animation de décor d'une carte : bande d'images, une colonne de 16 px par case animée, une rangée par phase.
export interface MapAnimInfo {
  cells: { x: number; y: number }[]
  phases: number
  slot?: number[] // colonne de la bande de chaque case (absent = une colonne par case, i)
  tickMs?: number // durée d'une phase (ms) ; absent = TILE_ANIM_MS
  cols: number // colonnes de la bande : image de la case i à la phase p = (p * lignes + i div cols) * cols + i mod cols
  pngBase64: string
}

export type Direction = 'up' | 'down' | 'left' | 'right'

export interface WarpEvent {
  x: number
  y: number
  warpId: number
  group: number
  index: number
}

export interface MapConnection {
  dir: Direction
  offset: number
  group: number
  index: number
}

export interface ObjectEvent {
  localId: number
  graphicsId: number
  x: number
  y: number
  trainer: boolean
  sight: number // portée de vue d'un dresseur (cases)
  script: number
  movement: number // type de mouvement (voir npcMove.ts)
  range: number // portée de promenade : bas = horizontale, haut = verticale
  flag: number // si ce drapeau est posé, le PNJ n'est pas là (0 = toujours là)
  pushable?: boolean // rocher que FORCE peut pousser (son script teste l'attaque FORCE)
  reveal?: number // rocher : drapeau à effacer quand il tombe dans un trou (son double apparaît à l'étage du dessous)
  text?: string
}

export interface MapEntry {
  group: number
  index: number
  width: number
  height: number
  mapsec: number
  blocked: number
}

export interface MapCacheInfo {
  version: number
  romSha1: string
  tableOffset: number
  maps: MapEntry[]
}

export type CacheResult =
  | { status: 'ok'; info: MapCacheInfo; reused: boolean }
  | { status: 'error'; message: string }

export interface SpriteMeta {
  width: number
  height: number
  frames: number
}

export interface SpriteSheet extends SpriteMeta {
  pngBase64: string
}

// collision : 0 = libre, 1 = mur, 2 = eau (bloquée pour l'instant), 3 = herbe haute (libre)
export interface MapData {
  dark?: boolean // grotte sombre : on n'y voit qu'autour du joueur, Flash agrandit le cercle
  bikeOk?: boolean // vélo permis (octet 0x18 de l'en-tête de carte) ; absent = permis
  runOk?: boolean // course permise (octet 0x19 bit 1 de l'en-tête) ; absent = permise
  mapsec?: number // section de la carte (lieu) : certaines gardent leur musique même à vélo
  width: number
  height: number
  collision: number[]
  counters?: number[] // indices des cases comptoir (on parle au PNJ qui est derrière)
  ledges?: number[] // corniches : 0 rien, 1 saut vers l'est, 2 ouest, 3 nord, 4 sud
  elevations?: number[] // hauteur de chaque case 0-15 (plateaux de grotte, ponts) ; absent = une seule hauteur
  walls?: number[] // bords à sens unique (liserés de plateau), codes de shared/tileWalls ; absent = aucun
  wildAttr?: number[] // par case : comportement | type de rencontre << 9 (1 terre : herbe, sol de grotte ; 2 eau), attributs ROM
  wildRates?: { land?: number; water?: number } // taux des tables sauvages de la carte, absent = pas de sauvages
  anim: MapAnimInfo | null // eau, rives, cascades animées
  doors?: DoorInfo // portes animées des cases de passage
  topPngBase64: string | null // décor dessiné PAR-DESSUS le joueur (toits, cimes d'arbres), fond transparent
  events: MapEvents // panneaux, cases déclencheurs, scripts de carte
  scriptIr: ScriptIR | null // scripts décodés des PNJ de la carte
  pcs: { x: number; y: number; id?: number }[] // id = bloc de l'écran éteint ; ordinateurs (PC des Centres de soins, des maisons)
  warps: WarpEvent[]
  connections: MapConnection[]
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  surfBlobDirs?: import('./fieldFx').BlobDir[] // monture de Surf : image par direction (bas, haut, gauche, droite)
  pngBase64: string
}

export type MapDataResult =
  | { status: 'ok'; map: MapData }
  | { status: 'error'; message: string }
