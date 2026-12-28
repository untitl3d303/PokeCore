// Cinématique des Colonnes Lances : types, numéros et places. Supposé (lu dans la décompilation).

export interface SpearData {
  files: Record<number, Uint8Array> // modèles et animations, par numéro dans l'archive
  girl: boolean
}

export interface SpearActor {
  mesh: number
  anims: number[]
  frames: number[] // image de chaque animation
  playing: boolean
  loop: boolean
  all: boolean // toutes les animations avancent ensemble (sinon la première)
  second: 'once' | 'loop' | null
  speed: number
  visible: boolean
  pos: [number, number, number]
  scale: [number, number, number]
}

export type SpearEvent =
  | { kind: 'se' | 'cry'; id: number; pan: number }
  | { kind: 'music'; id: number }
  | { kind: 'fadeMusic'; frames: number }
  | { kind: 'say'; line: number }

/** Phrases de la scène : rang dans les textes de la carte. */
export const SPEAR_LINES = [14, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26]
export const SPEAR_FPS = 30

export const SONG = { lake: 1065, rise: 1214, strike: 1215 } // SEQ_D_RYAYHY, SEQ_PL_EV_GIRA, SEQ_PL_EV_GIRA2
// SEQ_SE_DP_CLIMAX01, 03, 06, 09, 10, 12 ; SEQ_SE_PL_W060, W082C, W392
export const SE = { fall: 1746, near: 1747, crack: 1748, rumble: 1749, land: 1750, open: 1751, shadow: 1477, roar: 1478, glow: 1479 }
export const DIALGA = 483
export const PALKIA = 484
export const GIRATINA = 487
export const HIGH = { distance: 316.5, angle: -59.05, half: 16.88, near: 10, far: 1008 }
export const LOW = { distance: 200, angle: 7, half: 14.61, near: 0.1, far: 2048 }
export const PAN = 0.55 // son d'un côté de l'écran
export const NORTH = 0 // première image de marche vers le haut, puis vers le bas
export const SOUTH = 4
export const STEP = 4 // tours par image de marche

export const actor = (mesh: number, anims: number[], pos: [number, number, number] = [0, 0, 0], more: Partial<SpearActor> = {}): SpearActor => ({
  mesh, anims, frames: anims.map(() => 0), playing: false, loop: false, all: false, second: null, speed: 1, visible: true, pos: [...pos], scale: [1, 1, 1], ...more
})

export type Steps = Generator<void, void, void>
