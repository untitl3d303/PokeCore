// Pyramide de Combat (Battle Pyramid) de la Zone de Combat d'Émeraude : constantes, types des tables lues dans la ROM (src/main/gbaPyramid.ts ->
// battle-frontier.json, champ pyramid), état du défi (HallState.pyramid), Sac de combat et indices donnés après les combats. Règles pures, sans ROM.
// Génération des étages : pyramidFloor.ts.
import { EM_SPECIAL_ONLY } from './specialMap'

export const FACILITY_PYRAMID = 6 // FRONTIER_FACILITY_PYRAMID
export const EM_BATTLE_PYRAMID = EM_SPECIAL_ONLY + 243 // CallBattlePyramidFunction (VAR_0x8004 = sous-fonction), vérifié FR / USA par romFrontierPyramid
export const EM_PYRAMID_STORE_ITEMS = EM_SPECIAL_ONLY + 449 // TryStoreHeldItemsInPyramidBag
export const EM_PYRAMID_TOSS_ITEMS = EM_SPECIAL_ONLY + 450 // ChooseItemsToTossFromPyramidBag
export const EM_PYRAMID_HAVE_ITEMS = EM_SPECIAL_ONLY + 451 // DoBattlePyramidMonsHaveHeldItem
export const EM_PYRAMID_CHOOSE_ITEMS = EM_SPECIAL_ONLY + 452 // BattlePyramidChooseMonHeldItems
export const EM_PYRAMID_HINT = EM_SPECIAL_ONLY + 516 // GetBattlePyramidHint (conseil du devin de l'accueil : une réplique parmi vingt)
export const PYRAMID_SPECIALS: number[] = [EM_PYRAMID_STORE_ITEMS, EM_PYRAMID_TOSS_ITEMS, EM_PYRAMID_HAVE_ITEMS, EM_PYRAMID_CHOOSE_ITEMS] // objets tenus : processus principal
export const SPECIAL_BATTLE_PYRAMID = 10 // DoSpecialTrainerBattle : le maître au sommet
// Cartes du groupe 26 (même numéro dans les ROM FR et USA : ordre des cartes du jeu)
export const PYRAMID_MAPS = { lobby: 25, floor: 26, top: 27 }
export const isPyramidFloor = (group: number, index: number): boolean => group === 26 && index === PYRAMID_MAPS.floor // étage tiré au hasard : chacun le sien
export const PYRAMID_FLOORS = 7 // étages avant le sommet
export const NUM_SQUARES = 16 // un étage = 4 x 4 plans de 8 x 8 cases
export const SQUARE_SIDE = 8
export const FLOOR_SIDE = 32
export const MAX_TRAINERS = 8
export const BAG_SLOTS = 10 // PYRAMID_BAG_ITEMS_COUNT
export const BAG_STACK = 99
export const ROUNDS = 20 // TOTAL_PYRAMID_ROUNDS
export const PICKUP_PER_ROUND = 10
export const ITEM_BALL_GFX = 59 // OBJ_EVENT_GFX_ITEM_BALL
export const LIGHT_START = 32 // pixels, à chaque étage
export const LIGHT_MAX = 120
export const LIGHT_PER_WIN = 4
export const LIGHT_TOP = 200
export const VAR_TEMP_D = 0x400d // le script de la carte relance la lumière quand elle vaut 1 (après un combat gagné)

// Sous-fonctions de CallBattlePyramidFunction (VAR_0x8004)
export const BP = {
  INIT: 0, GET_DATA: 1, SET_DATA: 2, SAVE: 3, SET_PRIZE: 4, GIVE_PRIZE: 5, SEED_FLOOR: 6, SET_ITEM: 7, HIDE_ITEM: 8, SET_TRAINERS: 9, SHOW_HINT: 10, UPDATE_STREAK: 11,
  LOCATION: 12, UPDATE_LIGHT: 13, CLEAR_ITEMS: 14, FLOOR_PALETTE: 15, START_MENU: 16, RESTORE_PARTY: 17
}
export const PYRAMID_SUBFUNCS = Object.values(BP)
// Données lues / écrites (VAR_0x8005)
export const PD = { PRIZE: 0, STREAK: 1, ACTIVE: 2, STREAK_50: 3, STREAK_OPEN: 4, ACTIVE_50: 5, ACTIVE_OPEN: 6, TRAINER_FLAGS: 7 }
export const LIGHT_SET = 0
export const LIGHT_GROW = 1

export interface PyramidTemplate {
  items: number
  trainers: number
  itemPos: number // OBJ_POSITIONS_*
  trainerPos: number
  run: number // multiplicateur de portée de vue quand le joueur court
  offsets: number[] // 8 plans possibles
}
export interface PyramidWildMon {
  species: number // numéro national
  lvl: number
  ability: number // 0, 1 ou 2 (au hasard)
  moves: number[]
}
export interface SquareObject {
  x: number
  y: number
  gfx: number
  movement: number
  range: number
  sight: number
  trainer: boolean
}
export interface PyramidSquare {
  blocks: number[] // 64 blocs bruts de la ROM (bloc | collision << 10 | hauteur << 12)
  objects: SquareObject[]
}
export interface PyramidTables {
  templates: PyramidTemplate[]
  options: number[][] // [seuil, modèle] : 5 lignes pour l'étage 0 (4) puis 5 par étage
  starts: number[] // première ligne des options de chaque étage
  pickSlots: number[][] // [seuil, case du tableau d'objets], 9 par étage
  pickStarts: number[]
  pickPct: number[] // 10 seuils (ramassage hors étage)
  pick50: number[][] // [tour][10] numéros d'objets
  pickOpen: number[][]
  wild50: PyramidWildMon[][] // [tour][8]
  wildOpen: PyramidWildMon[][]
  wildSlots: number[][] // [étage][12 emplacements] : numéro (0 à 7) du monstre du tour
  wildRates: number[] // [étage]
  hintTypes: number[] // 8 : genre d'indice de chaque dresseur de l'étage
  textGroups: number[][] // [classe de dresseur, groupe de phrases]
  hintTexts: string[][][] // [groupe][genre 0 à 2][phrase] ; les flèches sont { up } { left } { right } { down }
  prizeShort: number[]
  prizeLong: number[]
  squares: PyramidSquare[]
  exitBlock: number // METATILE_BattlePyramid_Exit (comportement 0x0d : on marche dessus pour monter)
  floorBlock: number
  scripts: { next: number; trainer: number; item: number; retire: number } // décalages dans la ROM
  texts: { rest: string; retire: string } // questions « se reposer » et « abandonner » (menu de la Pyramide)
}

// État du défi (HallState.pyramid) : tout est optionnel, une ancienne sauvegarde n'en a pas
export interface PyramidState {
  randoms: number[] // 4 nombres de 16 bits (SeedPyramidFloor)
  trainerIds: number[] // dresseurs de l'étage, par numéro de personnage - 1
  flags: number // dresseurs battus (bits)
  taken: number[] // objets ramassés de l'étage (numéro de personnage)
  light: number // rayon du cercle de lumière (pixels)
  bags: { key: string; qty: number }[][] // Sac de combat (10 cases) : un par niveau (50, ouvert), gardé d'un défi à l'autre
  record: number[]
  foe?: number // dresseur de l'étage affronté en ce moment (numéro de personnage)
}
export const newPyramid = (): PyramidState => ({ randoms: [0, 0, 0, 0], trainerIds: [], flags: 0, taken: [], light: LIGHT_START, bags: [[], []], record: [0, 0] })

// --- Sac de combat ---------------------------------------------------------------------------------------------------
export type PyramidBag = { key: string; qty: number }[]
export function bagAdd(bag: PyramidBag, key: string, qty: number): boolean {
  const slot = bag.find((b) => b.key === key)
  if (slot) {
    if (slot.qty >= BAG_STACK) return false
    slot.qty = Math.min(BAG_STACK, slot.qty + qty)
    return true
  }
  if (bag.length >= BAG_SLOTS) return false
  bag.push({ key, qty: Math.min(BAG_STACK, qty) })
  return true
}
export const bagRoom = (bag: PyramidBag, key: string): boolean => bag.some((b) => b.key === key && b.qty < BAG_STACK) || bag.length < BAG_SLOTS
export const bagCount = (bag: PyramidBag, key: string): number => bag.find((b) => b.key === key)?.qty ?? 0
export function bagTake(bag: PyramidBag, key: string, qty = 1): boolean {
  const i = bag.findIndex((b) => b.key === key)
  if (i < 0 || bag[i].qty < qty) return false
  bag[i].qty -= qty
  if (bag[i].qty <= 0) bag.splice(i, 1)
  return true
}
// Le Sac vu comme un sac ordinaire (clé -> quantité) pour réutiliser les soins et les objets tenus du jeu ; retour en gardant l'ordre des cases.
export const bagAsItems = (bag: PyramidBag): Record<string, number> => Object.fromEntries(bag.map((b) => [b.key, b.qty]))
export function bagFromItems(old: PyramidBag, items: Record<string, number>): PyramidBag {
  const out: PyramidBag = []
  for (const b of old) if ((items[b.key] ?? 0) > 0) out.push({ key: b.key, qty: Math.min(BAG_STACK, items[b.key]) })
  for (const [key, qty] of Object.entries(items)) if (qty > 0 && !out.some((b) => b.key === key)) out.push({ key, qty: Math.min(BAG_STACK, qty) })
  return out.slice(0, BAG_SLOTS)
}

// --- lumière -----------------------------------------------------------------------------------------------------------
export const grownLight = (r: number): number => Math.min(LIGHT_MAX, r + LIGHT_PER_WIN)

// --- niveau des monstres sauvages --------------------------------------------------------------------------------------
// GenerateBattlePyramidWildMon : niveau 50 = niveau du tableau -5 + (0 à 10) ; niveau ouvert = plus haut niveau (60 au minimum) - écart du tableau -5 + (0 à 10)
export function wildLevel(open: boolean, tableLvl: number, highest: number, rng: () => number, minOpen = 60, level50 = 50): number {
  const jitter = Math.floor(rng() * 11) - 5
  return Math.max(1, Math.min(100, open ? Math.max(minOpen, highest) - tableLvl + jitter : tableLvl + jitter + (level50 - 50)))
}
// (série / 7) % 20 : SetPickupItem et GenerateBattlePyramidWildMon reviennent au 1er tour après le 20e (GetBattlePyramidPickupItemId, lui, plafonne)
export const pyramidRound = (streak: number): number => Math.floor(streak / PYRAMID_FLOORS) % ROUNDS
// Emplacement de rencontre : les douze emplacements de la terre (20 20 10 10 10 10 5 5 4 4 1 1)
const WEIGHTS = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1]
export function rollSlot(rng: () => number): number {
  let r = Math.floor(rng() * 100)
  for (let i = 0; i < WEIGHTS.length; i++) {
    if (r < WEIGHTS[i]) return i
    r -= WEIGHTS[i]
  }
  return WEIGHTS.length - 1
}

// --- objets ramassés (SetPickupItem) --------------------------------------------------------------------------------------
// Nombre aléatoire du jeu pour les objets du sol : graine = un des nombres de l'étage, puis (rang + 1) tirages
export function pickupRoll(seed: number, rank: number): number {
  let v = seed & 0xffff
  let r = 0
  for (let i = 0; i < rank + 1; i++) {
    v = (Math.imul(1103515245, v) + 24691) >>> 0
    r = (v >>> 16) % 100
  }
  return r
}
export function pickupItem(t: PyramidTables, open: boolean, floor: number, streak: number, randoms: number[], trainers: number, localId: number): number {
  const rank = localId - trainers - 1
  const roll = pickupRoll(randoms[Math.floor(rank / 2)], Math.max(0, rank))
  let i = t.pickStarts[floor] ?? 0
  for (; i < t.pickSlots.length; i++) if (roll < t.pickSlots[i][0]) break
  const row = (open ? t.pickOpen : t.pick50)[pyramidRound(streak)]
  return row?.[t.pickSlots[Math.min(i, t.pickSlots.length - 1)][1]] ?? 0
}

// --- indices donnés après un combat (ShowPostBattleHintText) --------------------------------------------------------------
export const HINT_EXIT = 0
export const HINT_ITEMS = 1
export const HINT_TRAINERS = 2
// sens de la sortie (0 haut, 1 gauche, 2 droite, 3 bas) selon l'écart (dx, dy) entre le dresseur et la sortie
export function exitDirection(x: number, y: number): number {
  if (x > 0 && y > 0) return x >= y ? 2 : 3
  if (x < 0 && y < 0) return x > y ? 0 : 1
  if (x === 0) return y > 0 ? 3 : 0
  if (y === 0) return x > 0 ? 2 : 1
  if (x < 0) return x + y > 0 ? 3 : 1
  return x + y >= 0 ? 2 : 0
}
export interface HintInput {
  type: number // genre de la table (3 à 8) ou 0 à 2
  dx: number
  dy: number
  hasExit: boolean
  items: number // objets restants
  trainers: number // dresseurs restants
}
// { kind: 0 sortie, 1 objets, 2 dresseurs ; index : phrase }
export function hintOf(h: HintInput): { kind: number; index: number } {
  const far = [0, 0, 0, 8, 8, 16, 16, 24, 24][h.type] ?? 8
  const fallback = h.type === 3 || h.type === 5 || h.type === 7 ? HINT_TRAINERS : h.type === 0 ? HINT_EXIT : HINT_ITEMS
  const kind = h.type === 1 ? HINT_ITEMS : h.type === 2 ? HINT_TRAINERS : h.type === 0 ? HINT_EXIT : fallback
  const exitWanted = h.type === 0 || (h.type >= 3 && h.hasExit && (Math.abs(h.dx) >= far || Math.abs(h.dy) >= far))
  if (exitWanted && h.hasExit) return { kind: HINT_EXIT, index: exitDirection(h.dx, h.dy) }
  if (h.type === 0) return { kind: HINT_EXIT, index: 0 }
  return { kind, index: kind === HINT_ITEMS ? Math.min(8, h.items) : Math.min(7, h.trainers) }
}

// --- départ d'un défi, conseil du devin, monstres sauvages ---------------------------------------------------------------
// InitPyramidBagItems : Sac de combat neuf = une Hyper Potion et une Huile (numéros d'objets du jeu, les mêmes dans toutes les ROM)
export const ITEM_HYPER_POTION = 21
export const ITEM_ETHER = 34
export function newBattleBag(): PyramidBag {
  const bag: PyramidBag = []
  bagAdd(bag, `item:${ITEM_HYPER_POTION}`, 1)
  bagAdd(bag, `item:${ITEM_ETHER}`, 1)
  return bag
}
// GetBattlePyramidHint (VAR_0x8004 = série) : (série / 7) % 20 = la réplique du devin
export const pyramidHintIndex = (streak: number): number => pyramidRound(streak)
// GenerateBattlePyramidWildMon (correctif de l'accès hors tableau) : à partir de la série 140, tous les IV valent 15 à 31 (le même)
export const WILD_IV_STREAK = 140
export const wildIv = (streak: number, rng: () => number): number | null => (streak >= WILD_IV_STREAK ? 15 + Math.floor(rng() * 17) : null)
// Ordre des objets au sol hors d'un étage (GetBattlePyramidPickupItemId, capacité Ramassage) : plafonné à 20 tours
export const pyramidPickupRound = (streak: number): number => Math.min(ROUNDS - 1, Math.floor(streak / PYRAMID_FLOORS))

// Dresseurs de l'étage encore à battre (ShowPostBattleHintText) : nombre prévu par le modèle moins les bits posés
export const trainersLeft = (planned: number, flags: number): number => {
  let n = planned
  for (let i = 0; i < MAX_TRAINERS; i++) if (flags & (1 << i)) n--
  return Math.max(0, n)
}
