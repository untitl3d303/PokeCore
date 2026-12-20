// Fosse de Combat (Battle Pike) de la Zone de Combat d'Émeraude : règles pures. 14 salles, 3 portes au choix par salle, indice de la dame,
// type de salle tiré avec les règles du jeu, statut infligé selon types et talents, monstres sauvages. Données lues dans la ROM par structure
// (src/main/gbaPike.ts -> battle-frontier.json, champ pike) ; état du défi dans save.tent.halls.pike (HallState.pike) et save.tent.run.
import { EM_SPECIAL_ONLY } from './specialMap'
import type { SpeechWord } from './battleTent'

export const FACILITY_PIKE = 5 // FRONTIER_FACILITY_PIKE
export const NUM_PIKE_ROOMS = 14
export const EM_BATTLE_PIKE = EM_SPECIAL_ONLY + 242 // CallBattlePikeFunction (VAR_0x8004 = sous-fonction), vérifié FR / USA par romFrontierPike
export const SPECIAL_BATTLE_PIKE_SINGLE = 7 // DoSpecialTrainerBattle
export const SPECIAL_BATTLE_PIKE_DOUBLE = 9
export const VAR_OBJ_GFX_ID_1 = 0x4011
// Cartes du groupe 26 (même numéro dans les ROM FR et USA : ordre des cartes du jeu)
export const PIKE_MAPS = { lobby: 34, corridor: 35, threePath: 36, room: 37, final: 38, wild: 39 }

// Types de salle (PIKE_ROOM_*)
export const ROOM_SINGLE = 0
export const ROOM_HEAL_FULL = 1
export const ROOM_NPC = 2
export const ROOM_STATUS = 3
export const ROOM_HEAL_PART = 4
export const ROOM_WILD = 5
export const ROOM_HARD = 6
export const ROOM_DOUBLE = 7
export const ROOM_BRAIN = 8
export const ROOM_TYPES = 9
// Indices de la dame (PIKE_HINT_*)
export const HINT_NOSTALGIA = 0
export const HINT_WHISPERING = 1
export const HINT_MON = 2
export const HINT_PEOPLE = 3
export const HINT_BRAIN = 4
// Monstre de la salle à statut
export const STATUSMON_KIRLIA = 0
export const STATUSMON_DUSCLOPS = 1
// Statuts de la salle (PIKE_STATUS_*) -> identifiant du statut du combat
export const PIKE_STATUS_IDS = ['frz', 'brn', 'tox', 'par', 'slp']
// Objets de personnage fixes (numéros des images de personnages du jeu)
export const GFX_RECEPTIONIST = 28
export const GFX_GENTLEMAN = 48
export const GFX_KIRLIA = 225
export const GFX_DUSCLOPS = 226

// Sous-fonctions de CallBattlePikeFunction (VAR_0x8004)
export const PK = {
  SET_ROOM_TYPE: 0, GET_DATA: 1, SET_DATA: 2, IS_FINAL: 3, SET_OBJECTS: 4, GET_ROOM_TYPE: 5, IN_WILD_ROOM: 6, OUT_WILD_ROOM: 7, SAVE: 8, DUMMY1: 9, DUMMY2: 10,
  GET_STATUS: 11, GET_STATUS_MON: 12, HEAL_ONE_TWO: 13, NPC_MESSAGE: 14, FLASH: 15, IS_IN: 16, SET_HINT: 17, GET_HINT_ID: 18, GET_HINT: 19, CLEAR_TRAINERS: 20,
  TRAINER_INTRO: 21, QUEEN_TYPE: 22, HEAL_BEFORE_QUEEN: 23, HEAL_ROOMS_OFF: 24, IS_FULL_HEALTH: 25, SAVE_ITEMS: 26, RESET_ITEMS: 27, INIT: 28
}
export const PIKE_SUBFUNCS = Object.values(PK)
// Données lues / écrites (VAR_0x8005)
export const PD = { PRIZE: 0, STREAK: 1, RECORD: 2, TOTAL: 3, ACTIVE: 4 }

export interface PikeWildMon {
  species: number // numéro national
  delta: number // niveau retiré
  moves: number[]
}
export interface PikeNpc {
  gfx: number
  speech: number[] // 3 phrases (début, milieu, fin du défi)
}
export interface PikeTables {
  wild: PikeWildMon[][][] // [niveau 50 / ouvert][en-tête 0 à 3][3 monstres : le 1er et le 2e sont toujours les mêmes serpents]
  rate: number // taux de rencontre de la salle sauvage
  slots: number[] // numéro (0 à 2) du monstre de la table pour chacun des 12 emplacements de rencontre
  npcs: PikeNpc[]
  speeches: SpeechWord[][]
  hints: number[] // indice de la dame de chaque type de salle
  healBefore: number[][] // [salle de l'indice][porte choisie] : monstres soignés avant la dame
}

// Réserve du défi (HallState.pike) : tout est optionnel, une ancienne sauvegarde n'en a pas
export interface PikeState {
  record: number[] // meilleure série [niveau]
  total: number[] // séries cumulées [niveau]
  hintIndex: number // porte désignée par la dame (0 à 5 : 0 à 2 ordinaire, 0 à 5 pour la dame de la Reine)
  hintType: number // type de salle annoncé
  healOff: boolean // salles de soin désactivées (choix du joueur)
  roomType: number // salle en cours
  status: number // statut infligé (PIKE_STATUS_*)
  statusMon: number
  npc: number // personnage de la salle du personnage qui parle
  wild: boolean // dans la salle sauvage
  foeB: number // 2e dresseur (combat double)
}
export const newPike = (): PikeState => ({ record: [0, 0], total: [0, 0], hintIndex: 0, hintType: 0, healOff: false, roomType: 0, status: 0, statusMon: 0, npc: 0, wild: false, foeB: 0 })

type Rng = () => number
const below = (n: number, rng: Rng): number => Math.floor(rng() * n)

// Nombre de monstres touchés / testés selon le numéro de la salle (battleNum)
export const statusCount = (battleNum: number): number => (battleNum <= 4 ? 1 : battleNum <= 9 ? 2 : 3)

export interface PikeMon {
  alive: boolean
  healthy: boolean // vivant et sans statut
  types: string[] // types Showdown (Steel, Poison...)
  ability: string // identifiant Showdown
}
const TYPE_PREVENTS: Record<string, string[]> = { tox: ['Steel', 'Poison'], frz: ['Ice'], par: ['Ground', 'Electric'], brn: ['Fire'], slp: [] }
const ABILITY_PREVENTS: Record<string, string[]> = { frz: ['magmaarmor'], brn: ['waterveil'], par: ['limber'], slp: ['insomnia', 'vitalspirit'], tox: ['immunity'] }
export const typePrevents = (m: PikeMon, st: string): boolean => m.types.some((t) => TYPE_PREVENTS[st].includes(t))
export const abilityPrevents = (m: PikeMon, st: string): boolean => ABILITY_PREVENTS[st].includes(m.ability)

const shuffled = (n: number, rng: Rng): number[] => {
  const idx = Array.from({ length: n }, (_, i) => i)
  for (let k = 0; k < 10; k++) {
    const a = below(n, rng)
    const b = below(n, rng)
    ;[idx[a], idx[b]] = [idx[b], idx[a]]
  }
  return idx
}

// TryInflictRandomStatus : statut tiré (poison grave 35 %, gel 25 %, paralysie 20 %, sommeil 10 %, brûlure 10 %) qui doit pouvoir toucher un des
// premiers monstres sains (types) ; monstres touchés = les premiers sains dont le talent et les types le permettent. null = personne de sain.
export function inflictStatus(mons: PikeMon[], battleNum: number, rng: Rng): { status: number; mon: number; hit: number[] } | null {
  const order = shuffled(mons.length, rng)
  const count = statusCount(battleNum)
  let last = ''
  let id = ''
  for (let guard = 0; guard < 2000; guard++) {
    const r = below(100, rng)
    id = r < 35 ? 'tox' : r < 60 ? 'frz' : r < 80 ? 'par' : r < 90 ? 'slp' : 'brn'
    if (id === last) continue
    last = id
    let j = 0
    let chosen = false
    for (const i of order) {
      if (mons[i].healthy) {
        j++
        if (!typePrevents(mons[i], id)) {
          chosen = true
          break
        }
      }
      if (j === count) break
    }
    if (j === 0) return null
    if (chosen) break
    if (guard === 1999) return null
  }
  const mon = id === 'frz' ? STATUSMON_DUSCLOPS : id === 'brn' ? (below(2, rng) !== 0 ? STATUSMON_DUSCLOPS : STATUSMON_KIRLIA) : STATUSMON_KIRLIA
  const hit: number[] = []
  let j = 0
  for (const i of order) {
    if (mons[i].healthy) {
      j++
      if (!abilityPrevents(mons[i], id) && !typePrevents(mons[i], id)) hit.push(i)
    }
    if (j === count) break
  }
  return { status: PIKE_STATUS_IDS.indexOf(id), mon, hit }
}

export interface RoomCtx {
  hints: number[]
  hintType: number
  hintIndex: number
  healOff: boolean
  twoAlive: boolean
  someHealthy: boolean
}
// GetNextRoomType (hors statut : l'appelant infligera le statut si la salle est ROOM_STATUS). `door` = porte choisie (VAR_0x8007).
export function nextRoomType(c: RoomCtx, door: number, rng: Rng): number {
  if (c.hintType === ROOM_BRAIN) return ROOM_BRAIN
  if (door === c.hintIndex) return c.hintType // la porte désignée par la dame : la salle annoncée
  // les deux autres portes ne peuvent pas être du même genre (même indice) que l'annonce
  const off = Array.from({ length: ROOM_TYPES - 1 }, (_, i) => c.hints[i] === c.hints[c.hintType])
  if (!off[ROOM_DOUBLE] && !c.twoAlive) off[ROOM_DOUBLE] = true
  if (!off[ROOM_STATUS] && !c.someHealthy) off[ROOM_STATUS] = true
  if (c.healOff) {
    off[ROOM_HEAL_FULL] = true
    off[ROOM_HEAL_PART] = true
  }
  const cand = off.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0)
  return cand.length ? cand[below(cand.length, rng)] : ROOM_NPC
}

// SetHintedRoom : { queen } si la salle d'après est celle de la Reine ; sinon porte (0 à 2) et type annoncés
export function pickHint(queenNext: boolean, c: Pick<RoomCtx, 'healOff' | 'twoAlive' | 'someHealthy'>, rng: Rng): { queen: boolean; index: number; type: number } {
  if (queenNext) return { queen: true, index: below(6, rng), type: ROOM_BRAIN }
  const index = below(3, rng)
  const pool = Array.from({ length: ROOM_TYPES - 1 }, (_, i) => i).filter((i) => !(c.healOff && (i === ROOM_HEAL_FULL || i === ROOM_HEAL_PART)))
  let type = pool[below(pool.length, rng)]
  if (type === ROOM_STATUS && !c.someHealthy) type = ROOM_NPC
  if (type === ROOM_DOUBLE && !c.twoAlive) type = ROOM_NPC
  return { queen: false, index, type }
}

// Reine : GetPikeQueenFightType (nextRoom 1 = la salle d'après)
export const queenSlots = (starts: number[]): { silver: number; gold: number; step: number; offset: number } => ({ silver: starts[0], gold: starts[1], step: starts[2], offset: starts[3] })
export function queenType(starts: number[], streak: number, nextRoom: number, symbols: number): number {
  const q = queenSlots(starts)
  const w = streak + nextRoom + q.offset
  if (symbols < 2) return w === starts[symbols] ? symbols + 1 : 0
  if (w === q.silver) return 3
  return w === q.gold || (w > q.gold && (w - q.gold) % q.step === 0) ? 4 : 0
}

// Série -> en-tête des monstres sauvages (une série de 20 défis de 14 salles par palier)
export const wildHeaderId = (streak: number): number => (streak <= 20 * NUM_PIKE_ROOMS ? 0 : streak <= 40 * NUM_PIKE_ROOMS ? 1 : streak <= 60 * NUM_PIKE_ROOMS ? 2 : 3)
export const pikeMonIndex = (w: PikeWildMon[], species: number): number => (species === w[0].species ? 0 : species === w[1].species ? 1 : 2)
// Niveau du monstre sauvage : niveau 50 = 50 moins l'écart ; niveau ouvert = plus haut niveau de l'équipe moins l'écart, 60 au minimum
export function wildLevel(lvl: number, highest: number, delta: number, minOpen = 60, level50 = 50): number {
  if (lvl === 0) return level50 - delta
  return highest < minOpen ? minOpen : Math.max(minOpen, highest - delta)
}
// Emplacement de rencontre (douze emplacements de la terre : 20 20 10 10 10 10 5 5 4 4 1 1)
export const WILD_SLOT_WEIGHTS = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1]
export function rollWildSlot(rng: Rng): number {
  let r = below(100, rng)
  for (let i = 0; i < WILD_SLOT_WEIGHTS.length; i++) {
    if (r < WILD_SLOT_WEIGHTS[i]) return i
    r -= WILD_SLOT_WEIGHTS[i]
  }
  return WILD_SLOT_WEIGHTS.length - 1
}
