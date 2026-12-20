// Butte d'entraînement d'Émeraude : types des données lues dans la ROM (main/gbaTrainerHill.ts) et règles pures du défi
// (niveau des adversaires, plan des étages, chronomètre, prix). Rien du jeu en dur : tout vient de la ROM de chaque joueur.
import type { SpeechWord } from './battleTent'
import { EM_SPECIAL_ONLY } from './specialMap'

export const HILL_MODES = 4 // Normal, Variété, Unique, Expert
export const HILL_FLOORS = 4
export const HILL_PER_FLOOR = 2 // dresseurs par étage
export const HILL_WIDTH = 16
export const HILL_MAIN = 16 // 16 x 16 cases générées sous 5 rangées fixes (entrée et sortie)
export const HILL_MARGIN = 5
export const HILL_MAX_TIME = 215999 // 60 * 60 * 60 - 1 (images de 1/60 s)
export const HILL_PRIMARY_METATILES = 512 // numéros de blocs de l'étage = valeur + 512
export const HILL_MON_SLOTS = [[0, 1, 2], [3, 4, 5]] // monstres joués par chaque dresseur

// Pseudo-numéros de dresseur pour le combat (jamais ceux de la ROM) : base + étage * 2 + rang
export const HILL_TRAINER_BASE = 0x20000

export const EM_TRAINER_HILL = EM_SPECIAL_ONLY + 507 // CallTrainerHillFunction
export const EM_HILL_RECORDS = EM_SPECIAL_ONLY + 518 // ShowTrainerHillRecords
export const HILL_SPECIALS = [EM_TRAINER_HILL, EM_HILL_RECORDS]
// Sous-fonctions de CallTrainerHillFunction (VAR_0x8004)
export const HF = {
  START: 0, OWNER_STATE: 1, PRIZE: 2, FINAL_TIME: 3, RESUME: 4, LOST: 5, STATUS: 6, TIME: 7, ALL_FLOORS: 8, EREADER: 9, IN_CHALLENGE: 10,
  POST_TEXT: 11, ALL_FLAGS: 12, GET_SAVED: 13, SET_SAVED: 14, CLEAR_SAVED: 15, WON: 16, SET_MODE: 17
} as const

export interface HillMon {
  species: number // numéro national
  item: number
  moves: number[]
  evs: number[] // PV, Att, Déf, Vit, Att.Spé, Déf.Spé
  ivs: number[]
  ability: number // 0 ou 1
  personality: number
  nickname: string
  friendship: number
}

export interface HillTrainer {
  name: string
  cls: number // classe de la Zone de Combat
  before: SpeechWord[]
  win: SpeechWord[] // quand il gagne
  lose: SpeechWord[] // quand il perd
  after: SpeechWord[] // après le combat
  mons: HillMon[] // 6 fiches : 3 jouées par dresseur
}

export interface HillFloor {
  n1: number
  n2: number
  trainers: HillTrainer[]
  tiles: number[] // 256 : blocs (+ 512), rangée par rangée
  coll: number[] // 16 rangées de 16 bits, bit (15 - x) = case bloquée
  coords: number[] // 0bYYYYXXXX, en partant de la rangée 5
  dirs: number // 4 bits par dresseur
  ranges: number // 4 bits par dresseur
}

export interface HillMode {
  numTrainers: number
  numFloors: number
  floors: HillFloor[]
}

export type MapRef = [number, number] // groupe, numéro de carte
export interface HillMaps {
  entrance: MapRef
  floors: MapRef[] // 1F à 4F
  roof: MapRef
}

export interface HillData {
  header: number // décalage ROM de l'en-tête de la carte du 1er étage (blocs des étages)
  maps: HillMaps
  modes: HillMode[]
  prizes: number[][] // 20 listes de 6 objets : 10 de l'ensemble 0, 10 de l'ensemble 1
  script: number // décalage ROM du script des dresseurs de la Butte (trainerbattle de type 12)
}

// État du défi dans la sauvegarde (champs optionnels).
export interface HillState {
  mode: number
  active: boolean // défi en cours (de « C'est parti » à la sortie)
  timer: number // images de 1/60 s au dernier enregistrement
  since: number | null // heure (ms) de la reprise du chronomètre, null = arrêté
  spokeToOwner: boolean
  checkedFinalTime: boolean
  receivedPrize: boolean
  hasLost: boolean
  flags: number // dresseurs battus : 1 bit par dresseur (étage * 2 + rang)
  saved: boolean // « partie enregistrée avant d'entrer »
  best: number[] // meilleur temps de chaque mode (images), HILL_MAX_TIME = aucun
}

export function newHillState(): HillState {
  return { mode: 0, active: false, timer: 0, since: null, spokeToOwner: false, checkedFinalTime: false, receivedPrize: false, hasLost: false, flags: 0, saved: false, best: Array(HILL_MODES).fill(HILL_MAX_TIME) }
}

// Images de 1/60 s écoulées (enregistrées + en cours), plafonnées comme le jeu.
export function hillElapsed(s: HillState, now: number): number {
  const extra = s.since === null ? 0 : Math.max(0, Math.floor(((now - s.since) * 60) / 1000))
  return Math.min(HILL_MAX_TIME, s.timer + extra)
}

// Minutes, secondes entières et centièmes comme le jeu (les images restantes * 168 / 100).
export function hillClock(frames: number): { min: number; sec: number; frac: number } {
  const total = Math.min(HILL_MAX_TIME, Math.max(0, frames))
  const rest = total % 3600
  return { min: Math.floor(total / 3600), sec: Math.floor(rest / 60), frac: Math.floor(((rest % 60) * 168) / 100) }
}

export const pad2 = (n: number): string => String(n).padStart(2, '0')
export const hillClockText = (frames: number): string => {
  const c = hillClock(frames)
  return `${pad2(c.min)}:${pad2(c.sec)}.${pad2(c.frac)}`
}

// Plan d'un étage : cases (x, y de la carte, bloc, bloquée) des 16 x 16 cases générées sous les 5 rangées fixes.
export function floorCells(f: HillFloor): { x: number; y: number; id: number; imp: boolean }[] {
  const out: { x: number; y: number; id: number; imp: boolean }[] = []
  for (let y = 0; y < HILL_MAIN; y++) {
    for (let x = 0; x < HILL_WIDTH; x++) {
      out.push({ x, y: y + HILL_MARGIN, id: f.tiles[y * HILL_WIDTH + x] + HILL_PRIMARY_METATILES, imp: ((f.coll[y] >> (HILL_WIDTH - 1 - x)) & 1) === 1 })
    }
  }
  return out
}

// Dresseur i d'un étage : case, direction (type de mouvement de la ROM : haut 7, bas 8, gauche 9, droite 10) et portée de vue.
export function trainerSpot(f: HillFloor, i: number): { x: number; y: number; movement: number; sight: number } {
  const c = f.coords[i]
  const bits = i << 2
  return { x: c & 0xf, y: ((c >> 4) & 0xf) + HILL_MARGIN, movement: ((f.dirs >> bits) & 0xf) + 7, sight: (f.ranges >> bits) & 0xf }
}

export const hillTrainerId = (floor: number, i: number): number => HILL_TRAINER_BASE + floor * HILL_PER_FLOOR + i
export const hillTrainerOf = (id: number): { floor: number; i: number } | null =>
  id >= HILL_TRAINER_BASE && id < HILL_TRAINER_BASE + HILL_FLOORS * HILL_PER_FLOOR ? { floor: Math.floor((id - HILL_TRAINER_BASE) / HILL_PER_FLOOR), i: (id - HILL_TRAINER_BASE) % HILL_PER_FLOOR } : null
export const hillFlagBit = (floor: number, i: number): number => 1 << (floor * HILL_PER_FLOOR + i)

// Liste de prix et objet donné : ensemble selon la somme des numéros de dresseurs, liste selon leur ou-exclusif, rang selon le temps.
export function hillPrize(mode: HillMode, modeId: number, prizes: number[][], frames: number, gameClear: boolean): number {
  let sum = 0
  let xor = 0
  for (const f of mode.floors) {
    sum += f.n1 + f.n2
    xor ^= f.n1 & 0x1f
    xor ^= f.n2 & 0x1f
  }
  const lists = prizes.length / 2
  const set = Math.floor(sum / 256) % 2
  const allowTms = gameClear && mode.numTrainers === HILL_FLOORS * HILL_PER_FLOOR
  let i = xor % (allowTms ? lists : lists / 2)
  if (modeId === 3) i = (i + 1) % lists
  const list = prizes[set * lists + i] ?? []
  const minutes = Math.floor(frames / 3600)
  const rank = minutes < 12 ? 0 : minutes < 13 ? 1 : minutes < 14 ? 2 : minutes < 16 ? 3 : minutes < 18 ? 4 : 5
  return list[rank] ?? 0
}

// Étage (0 à 3) d'une carte, -1 si ce n'en est pas un.
export const floorOfMap = (maps: HillMaps, group: number, index: number): number => maps.floors.findIndex((m) => m[0] === group && m[1] === index)
