// Baies plantées (Émeraude) : arbres à baies de la carte, croissance en temps réel (heure du PC).
// Logique pure ; les durées et rendements viennent de la table des baies de la ROM (main/gbaBerries.ts).
import { EM_SPECIAL_ONLY } from './specialMap'

export const BERRY_TREES_COUNT = 128 // arbres par partie (numéro d'arbre = champ « portée / arbre » de l'objet de carte)
export const BAG_POCKET_BERRIES = 5 // poche « Baies » du Sac (numéros de Rouge Feu)
export const FIRST_BERRY_ITEM = 133 // Émeraude : numéro d'objet de la 1re baie (43 baies consécutives, la dernière est la baie Enigma)
export const BERRY_COUNT = 43
export const LAST_BERRY_ITEM = FIRST_BERRY_ITEM + BERRY_COUNT - 1
export const NUM_WATER_STAGES = 4
export const REGROWTH_MAX = 10 // la 10e repousse tue l'arbre
export const DEAD_TIME_FACTOR = 71 // absent plus de 71 fois la durée d'un stade : l'arbre est mort

export const STAGE = { none: 0, planted: 1, sprouted: 2, taller: 3, flowering: 4, berries: 5, sparkling: 255 } as const

// Un arbre : baie (1 à 43, 0 = rien), stade, minutes avant le stade suivant, arrosages (bits 0 à 3 = stades 1 à 4), rendement
export interface TreeState {
  berry: number
  stage: number
  mins: number
  water: number
  yield: number
  regrow: number
  stop?: boolean // croissance gelée jusqu'à ce que le joueur ait vu l'arbre (arbres de départ)
}

export interface BerryInfo {
  name: string
  stageHours: number // durée d'un stade en heures
  minYield: number
  maxYield: number
  flavors?: [number, number, number, number, number] // piquant, sec, sucré, amer, acide (table de la ROM) : lues par le Coffret
  smoothness?: number // douceur de la baie
}

export interface BerrySave {
  trees: Record<number, TreeState>
  at: number // dernière mise à jour (millisecondes, horloge du PC)
}

// Specials des arbres (numéros Émeraude de gSpecials ; vérifiés sur la ROM par le test de romBerries.test.ts)
export const EM_BERRY_DATA = EM_SPECIAL_ONLY + 44 // ObjectEventInteractionGetBerryTreeData : 0x8004 stade, 0x8005 arrosages, 0x8006 rendement
export const EM_BERRY_NAME = EM_SPECIAL_ONLY + 45 // ...GetBerryName : {STR_VAR_1} = nom de la baie
export const EM_BERRY_COUNT_STRING = EM_SPECIAL_ONLY + 46 // ...GetBerryCountString : {STR_VAR_1} = « <nom> Baie(s) »
export const EM_BERRY_CHOOSE = EM_SPECIAL_ONLY + 47 // Bag_ChooseBerry : choix d'une baie du Sac (VAR_ITEM_ID, 0 = annulé)
export const EM_BERRY_PLANT = EM_SPECIAL_ONLY + 48 // ...PlantBerryTree : plante la baie VAR_ITEM_ID
export const EM_BERRY_PICK = EM_SPECIAL_ONLY + 49 // ...PickBerryTree : ajoute les baies au Sac (0x8004 = 1 si fait)
export const EM_BERRY_REMOVE = EM_SPECIAL_ONLY + 50 // ...RemoveBerryTree : le sol redevient vide
export const EM_BERRY_WATER = EM_SPECIAL_ONLY + 51 // ...WaterBerryTree : arrose
export const EM_PLAYER_HAS_BERRIES = EM_SPECIAL_ONLY + 52 // PlayerHasBerries : specialvar, 1 si le Sac a une baie
export const EM_BERRY_WATER_ANIM = EM_SPECIAL_ONLY + 112 // DoWateringBerryTreeAnim : animation de l'arrosoir (sans effet ici)
export const EM_DAILY_PLANTED = EM_SPECIAL_ONLY + 350 // IncrementDailyPlantedBerries : compteur de télé, sans effet
export const EM_DAILY_PICKED = EM_SPECIAL_ONLY + 351 // IncrementDailyPickedBerries : compteur de télé, sans effet
export const BERRY_SPECIALS = [EM_BERRY_DATA, EM_BERRY_NAME, EM_BERRY_COUNT_STRING, EM_BERRY_CHOOSE, EM_BERRY_PLANT, EM_BERRY_PICK, EM_BERRY_REMOVE, EM_BERRY_WATER, EM_PLAYER_HAS_BERRIES]
export const BERRY_NO_EFFECT = [EM_BERRY_WATER_ANIM, EM_DAILY_PLANTED, EM_DAILY_PICKED]

export const VAR_ITEM_ID = 0x800e

export const isBerryItem = (item: number): boolean => item >= FIRST_BERRY_ITEM && item <= LAST_BERRY_ITEM
export const berryOfItem = (item: number): number => (isBerryItem(item) ? item - FIRST_BERRY_ITEM + 1 : 1)
export const itemOfBerry = (berry: number): number => FIRST_BERRY_ITEM + Math.max(1, Math.min(BERRY_COUNT, berry)) - 1

export const emptyTree = (): TreeState => ({ berry: 0, stage: 0, mins: 0, water: 0, yield: 0, regrow: 0 })

export function wateredCount(t: TreeState): number {
  return [1, 2, 4, 8].filter((b) => t.water & b).length
}

const stageMinutes = (info: BerryInfo): number => info.stageHours * 60

// Rendement : au minimum sans arrosage ; sinon tirage dans la tranche du nombre d'arrosages (formule de la ROM, arrondi vers le haut)
export function calcYield(info: BerryInfo, water: number, rand: () => number): number {
  const { minYield: min, maxYield: max } = info
  if (water === 0) return min
  const lo = (max - min) * (water - 1)
  const hi = (max - min) * water
  const v = lo + Math.floor(rand() * (hi - lo + 1))
  return (v % NUM_WATER_STAGES >= NUM_WATER_STAGES / 2 ? Math.floor(v / NUM_WATER_STAGES) + 1 : Math.floor(v / NUM_WATER_STAGES)) + min
}

// Plante une baie (stade 1 = planté ; les arbres de départ passent par ici avec stop = vrai)
export function plant(berry: number, stage: number, info: BerryInfo, allowGrowth: boolean, rand: () => number): TreeState {
  const t: TreeState = { berry, stage, mins: stageMinutes(info), water: 0, yield: 0, regrow: 0 }
  if (stage === STAGE.berries) {
    t.yield = calcYield(info, 0, rand)
    t.mins *= 4
  }
  if (!allowGrowth) t.stop = true
  return t
}

// Un stade de plus ; faux = rien n'a changé (sol vide ou croissance gelée)
function grow(t: TreeState, info: BerryInfo, rand: () => number): boolean {
  if (t.stop) return false
  switch (t.stage) {
    case STAGE.none:
      return false
    case STAGE.flowering:
      t.yield = calcYield(info, wateredCount(t), rand)
      t.stage++
      return true
    case STAGE.berries:
      t.water = 0
      t.yield = 0
      t.stage = STAGE.sprouted
      if (++t.regrow >= REGROWTH_MAX) Object.assign(t, emptyTree())
      return true
    default:
      t.stage++
      return true
  }
}

// Fait avancer un arbre de `minutes` minutes ; renvoie le nouvel état (le même objet, modifié)
export function advance(t: TreeState, minutes: number, infoOf: (berry: number) => BerryInfo, rand: () => number): TreeState {
  if (!t.berry || !t.stage || t.stop || minutes <= 0) return t
  const info = infoOf(t.berry)
  if (minutes >= stageMinutes(info) * DEAD_TIME_FACTOR) return Object.assign(t, emptyTree()) // absent trop longtemps : l'arbre est mort
  let left = minutes
  while (left !== 0) {
    if (t.mins > left) {
      t.mins -= left
      break
    }
    left -= t.mins
    t.mins = stageMinutes(info)
    if (!grow(t, info, rand)) break
    if (t.stage === STAGE.berries) t.mins *= 4
    if (!t.berry) break // mort à la 10e repousse
  }
  return t
}

// Arrose : seulement du stade 1 au 4, une fois par stade ; faux = rien à arroser
export function water(t: TreeState): boolean {
  if (t.stage < STAGE.planted || t.stage > STAGE.flowering) return false
  t.water |= 1 << (t.stage - 1)
  return true
}

// Images de la planche d'une baie (9 images de 16 x 32) : sol, pousse (2), puis 5 stades à 2 images (les stades 4 et 5 répètent la même)
export const BERRY_SHEET_FRAMES = 9
export const BERRY_FRAME_W = 16
export const BERRY_FRAME_H = 32
const STAGE_FRAMES: [number, number][] = [[0, 0], [1, 2], [3, 4], [5, 6], [7, 8]]
// Image à l'instant `phase` (0, 1, ...) pour le stade 1 à 5 : animations du jeu (stade 1 : sol fixe ; stades 2 et 3 : 2 images en alternance)
export function berryFrame(stage: number, phase: number): number {
  const f = STAGE_FRAMES[Math.max(0, Math.min(4, stage - 1))]
  return f[phase % 2]
}

// Numéro d'image de planche pour les arbres dessinés comme objets de carte (au-delà des 256 objets d'événement de la ROM)
export const BERRY_SPRITE_BASE = 1000
export const berrySpriteId = (berry: number): number => BERRY_SPRITE_BASE + berry

// Vue envoyée à l'écran : par arbre, baie et stade seulement
export interface TreeView {
  berry: number
  stage: number
}
export type TreesView = Record<number, TreeView>

// Arbres de départ de la nouvelle partie (commande setberrytree : arbre, baie, stade) : croissance gelée jusqu'à ce que le joueur parle à l'arbre
export function seedTrees(seeds: { tree: number; berry: number; stage: number }[], infoOf: (berry: number) => BerryInfo, rand: () => number): BerrySave['trees'] {
  const trees: BerrySave['trees'] = {}
  for (const s of seeds) if (s.tree < BERRY_TREES_COUNT && s.berry >= 1 && s.berry <= BERRY_COUNT) trees[s.tree] = plant(s.berry, s.stage, infoOf(s.berry), false, rand)
  return trees
}

// Met les arbres à l'heure du PC : minutes écoulées depuis `at` (temps réel, même jeu fermé). Une horloge reculée ne change rien.
// Renvoie vrai si quelque chose a changé (à sauvegarder).
export function syncTrees(s: BerrySave, now: number, infoOf: (berry: number) => BerryInfo, rand: () => number): boolean {
  const minutes = Math.floor((now - s.at) / 60000)
  if (minutes <= 0) return false
  for (const t of Object.values(s.trees)) advance(t, minutes, infoOf, rand)
  s.at += minutes * 60000
  return true
}

export function viewOf(s: BerrySave): TreesView {
  const v: TreesView = {}
  for (const [id, t] of Object.entries(s.trees)) if (t.berry && t.stage) v[Number(id)] = { berry: t.berry, stage: t.stage }
  return v
}

// « BAIE ORAN » / « ORAN BERRY » : l'ordre des mots dépend de la langue de la ROM (lu dans la fonction du jeu, main/gbaBerries.ts)
export const berryCountText = (name: string, word: string, wordFirst: boolean): string => (wordFirst ? `${word} ${name}` : `${name} ${word}`)
// Mots de la ROM pour les phrases : pluriel dès 2 baies
export interface BerryTexts {
  names: string[] // nom de chaque baie (1 à 43 -> indice 0 à 42)
  one: string
  many: string
  wordFirst: boolean
}
export const berryItemText = (t: BerryTexts, item: number, quantity: number): string =>
  berryCountText(t.names[berryOfItem(item) - 1] ?? '', quantity < 2 ? t.one : t.many, t.wordFirst)
