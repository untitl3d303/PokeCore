// Tour des Dresseurs de l'Île 7 (Rouge Feu / Vert Feuille) : types des données lues dans la ROM (main/gbaTrainerTower.ts) et
// règles pures (défis, chronomètre, records, lot, abandon). Rien du jeu en dur : tout vient de la ROM de chaque joueur.
import type { SpeechWord } from './battleTent'
import type { HillMon } from './trainerHill'

export const TOWER_FLOORS = 8
export const TOWER_TYPES = 4 // Simple, Double, K.O., Mixte
export const TOWER_SINGLE = 0
export const TOWER_DOUBLE = 1
export const TOWER_KNOCKOUT = 2
export const TOWER_NO_TYPE = 3 // InitFloor : aucun dresseur à montrer
export const TOWER_MAX_TIME = 215999 // 60 * 60 * 60 - 1 (images de 1/60 s)
export const TOWER_TRAINER_BASE = 0x30000 // pseudo-numéros de dresseur pour le combat
export const TOWER_STACK_MAX = 999 // Sac : au-delà, le lot reste à prendre

export const CALL_TRAINER_TOWER = 404 // CallTrainerTowerFunc
export const MB_TOWER_MONITOR = 0xa3 // écran du chronomètre aux murs de la Tour (comportement de case)
export const NOT_IN_TOWER_LOBBY = 433 // IsPlayerNotInTrainerTowerLobby (infirmière)
export const SHOW_BATTLE_RECORDS = 196 // VAR_0x8004 = 1 : records de la Tour
export const TOWER_SPECIALS = [CALL_TRAINER_TOWER, NOT_IN_TOWER_LOBBY]
// Sous-fonctions (VAR_0x8004)
export const TF = {
  INIT_FLOOR: 0, SPEECH: 1, BATTLE: 2, TYPE: 3, CLEARED: 4, IS_CLEARED: 5, START: 6, OWNER_STATE: 7, PRIZE: 8, FINAL_TIME: 9,
  RESUME: 10, LOST: 11, STATUS: 12, TIME: 13, SHOW_RESULTS: 14, CLOSE_RESULTS: 15, DOUBLES: 16, NUM_FLOORS: 17, SHOULD_EXIT: 18,
  MUSIC: 19, BEATEN: 20
} as const
export const TOWER_TEXT = { INTRO: 2, PLAYER_LOST: 3, PLAYER_WON: 4, AFTER: 5 } as const

export interface TowerTrainer {
  name: string
  cls: number // classe de la Zone de Combat
  before: SpeechWord[]
  win: SpeechWord[] // quand il gagne
  lose: SpeechWord[] // quand il perd
  after: SpeechWord[]
  mons: (HillMon | null)[] // 6 fiches ; les dresseurs de remplissage n'en ont pas
}
export interface TowerFloor {
  type: number
  prize: number
  trainers: TowerTrainer[] // 3
}
export type MapRef = [number, number]
export interface TowerMaps {
  lobby: MapRef
  floors: MapRef[] // 1F à 8F
  inside: number[] // numéros de carte du bâtiment, même groupe que l'accueil (étages, toit, monte-charge)
}
export interface TowerData {
  floors: TowerFloor[][] // [défi][étage]
  maps: TowerMaps
  timeText: string // texte du chronomètre ({STR1} min, {STR2} s, {STR3} centièmes)
  headers: number[] // en-têtes ROM des 8 étages (blocs des mises en page)
  layouts: number[][] // [étage][simple, double, K.O.]
  singles: { gfx: number; cls: number; female: boolean }[]
  doubles: { gfx: [number, number]; cls: number; female: [boolean, boolean] }[]
  encounter: { cls: number; music: number }[] // le jeu compare avec la classe de dresseur
  songs: number[] // musique de rencontre par « musicId »
  prizes: number[] // objets
  idx: { single: number[][]; double: number[][]; knockout: number[][] } // fiches jouées à chaque étage
  trainerClass: number[] // classe de la Zone de Combat -> classe de dresseur
  trainerPic: number[] // -> image
}

export interface TowerState {
  type: number // défi en cours ou dernier choisi
  active: boolean
  floorsCleared: number
  timer: number // images de 1/60 s déjà comptées
  since: number | null // heure (ms) depuis laquelle le chronomètre tourne
  boot: number // programme qui a posé `since` : après une fermeture, le temps éteint n'est pas compté
  spokeToOwner: boolean
  checkedFinalTime: boolean
  hasLost: boolean
  prized: boolean[] // lot déjà reçu (une fois par défi, comme le jeu)
  best: number[]
}

export function newTowerState(): TowerState {
  return { type: 0, active: false, floorsCleared: 0, timer: 0, since: null, boot: 0, spokeToOwner: false, checkedFinalTime: false, hasLost: false, prized: Array(TOWER_TYPES).fill(false), best: Array(TOWER_TYPES).fill(TOWER_MAX_TIME) }
}

export const towerTrainerId = (floor: number, i: number): number => TOWER_TRAINER_BASE + floor * 3 + i
export const towerTrainerOf = (id: number): { floor: number; i: number } | null =>
  id >= TOWER_TRAINER_BASE && id < TOWER_TRAINER_BASE + TOWER_FLOORS * 3 ? { floor: Math.floor((id - TOWER_TRAINER_BASE) / 3), i: (id - TOWER_TRAINER_BASE) % 3 } : null

export const towerElapsed = (s: TowerState, boot: number, now: number): number => {
  const extra = s.since === null || s.boot !== boot ? 0 : Math.max(0, Math.floor(((now - s.since) * 60) / 1000))
  return Math.min(TOWER_MAX_TIME, s.timer + extra)
}

export const inTower = (m: TowerMaps, here: { group: number; index: number }): boolean => here.group === m.lobby[0] && m.inside.includes(here.index)
export const towerFloorOf = (m: TowerMaps, here: { group: number; index: number } | null): number =>
  here ? m.floors.findIndex((f) => f[0] === here.group && f[1] === here.index) : -1
