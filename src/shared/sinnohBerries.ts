// Plants de baies de Sinnoh : règles de Platine, pures (ni horloge ni hasard : la pousse du jeu n'a aucun tirage).
// Les durées, récoltes et assèchements viennent de la ROM (main/nds/gen4/gen4Berries).
import { SINNOH_LOOK } from './sinnohLooks'
import { SINNOH_BERRY } from './sinnohRun/items'

export const BERRY_PATCHES = 128
export const BERRY_COUNT = 64
export const FIRST_BERRY_DS = 149 // numéro DS de la baie 1
export const FIRST_MULCH_DS = 95 // numéro DS du premier paillis

export const BERRY_STAGE = { none: 0, planted: 1, sprouted: 2, growing: 3, blooming: 4, fruit: 5 } as const
/** Paillis : pousse (x3/4, sèche x1,5), humide (durée x1,5, sèche /2), stable (baies x1,5 plus longtemps), collant (repousses x1,5). */
export const MULCH = { none: 0, growth: 1, damp: 2, stable: 3, gooey: 4 } as const
export const SOIL = { veryDry: 0, dry: 1, moist: 2 } as const

const MAX_MOISTURE = 100
const MAX_RATING = 5
const FRUIT_STAGES = 4
const MAX_REPLANTS = 10

export interface BerryGrowth {
  stageHours: number // durée d'un stade
  drain: number // eau perdue par heure
  baseYield: number
}
/** `growth(b)` : données de la baie numéro b (1 à 64). */
export type GrowthOf = (berry: number) => BerryGrowth
export interface BerryStart {
  berry: number
  yield: number
}

export interface BerryPatch {
  berry: number // 1 à 64 ; 0 = terre vide
  stage: number // BERRY_STAGE
  mins: number // minutes avant le stade suivant
  wet: number // minutes pas encore comptées dans l'assèchement (0 à 59)
  replants: number
  yield: number // baies à cueillir (stade fruit seulement)
  moisture: number // eau, 0 à 100
  rating: number // note de récolte, 0 à 5 : -1 par heure à sec
  mulch: number // MULCH
  growing: boolean // faux : le plant attend d'avoir été vu à l'écran
}

export interface SinnohBerrySave {
  patches: Record<number, BerryPatch> // numéro de plant ; absent = terre vide
  at: number // dernière mise à jour (millisecondes)
}

export const emptyPatch = (): BerryPatch => ({ berry: 0, stage: 0, mins: 0, wet: 0, replants: 0, yield: 0, moisture: 0, rating: 0, mulch: 0, growing: false })

export const berryOfDs = (ds: number): number => (ds >= FIRST_BERRY_DS && ds < FIRST_BERRY_DS + BERRY_COUNT ? ds - FIRST_BERRY_DS + 1 : 0)
export const dsOfBerry = (berry: number): number => (berry ? berry + FIRST_BERRY_DS - 1 : 0)
export const mulchOfDs = (ds: number): number => (ds >= FIRST_MULCH_DS && ds < FIRST_MULCH_DS + 4 ? ds - FIRST_MULCH_DS + 1 : 0)
export const dsOfMulch = (mulch: number): number => (mulch ? mulch + FIRST_MULCH_DS - 1 : 0)

export const soilOf = (p: BerryPatch): number => (p.moisture === 0 ? SOIL.veryDry : p.moisture <= 50 ? SOIL.dry : SOIL.moist)

export function stageMinutes(g: BerryGrowth, mulch: number): number {
  const m = g.stageHours * 60
  if (mulch === MULCH.growth) return Math.floor((m * 3) / 4)
  return mulch === MULCH.damp ? m + Math.floor(m / 2) : m
}

function drainRate(g: BerryGrowth, mulch: number): number {
  if (mulch === MULCH.damp) return Math.floor(g.drain / 2)
  return mulch === MULCH.growth ? g.drain + Math.floor(g.drain / 2) : g.drain
}

const fruitStages = (mulch: number): number => (mulch === MULCH.stable ? FRUIT_STAGES + FRUIT_STAGES / 2 : FRUIT_STAGES)
export const maxReplants = (mulch: number): number => (mulch === MULCH.gooey ? MAX_REPLANTS + MAX_REPLANTS / 2 : MAX_REPLANTS)

/** Plante (terre vide seulement ; le paillis déjà posé reste). */
export function plantBerry(p: BerryPatch, berry: number, growth: GrowthOf): boolean {
  if (p.stage !== BERRY_STAGE.none || berry < 1 || berry > BERRY_COUNT) return false
  Object.assign(p, emptyPatch(), { berry, stage: BERRY_STAGE.planted, mins: stageMinutes(growth(berry), p.mulch), moisture: MAX_MOISTURE, rating: MAX_RATING, mulch: p.mulch, growing: true })
  return true
}

/** Paillis : terre vide et sans paillis seulement. */
export function mulchPatch(p: BerryPatch, mulch: number): boolean {
  if (p.stage !== BERRY_STAGE.none || p.mulch !== MULCH.none || mulch < 1 || mulch > 4) return false
  p.mulch = mulch
  return true
}

/** Arrose (Seau Psykokwak) : de la graine à la fleur. */
export function waterPatch(p: BerryPatch): boolean {
  if (p.stage < BERRY_STAGE.planted || p.stage > BERRY_STAGE.blooming) return false
  p.moisture = MAX_MOISTURE
  return true
}

/** Le plant a été vu à l'écran : il pousse désormais. */
export function seePatch(p: BerryPatch): boolean {
  if (p.growing || p.stage === BERRY_STAGE.none) return false
  p.growing = true
  return true
}

/** Cueille : la terre redevient vide (paillis compris). Vérifier la place au Sac avant. null = rien à cueillir. */
export function harvestPatch(p: BerryPatch): { berry: number; qty: number } | null {
  if (p.stage !== BERRY_STAGE.fruit) return null
  const got = { berry: p.berry, qty: p.yield }
  Object.assign(p, emptyPatch())
  return got
}

function drain(p: BerryPatch, g: BerryGrowth, minutes: number): void {
  if (p.stage === BERRY_STAGE.fruit) return
  const rate = drainRate(g, p.mulch)
  const total = minutes + p.wet
  let hours = Math.floor(total / 60)
  p.wet = total % 60
  if (!hours) return
  if (p.moisture >= rate * hours) {
    p.moisture -= rate * hours
    return
  }
  if (p.moisture > 0) {
    hours -= Math.ceil(p.moisture / rate)
    p.moisture = 0
  }
  p.rating = Math.max(0, p.rating - hours)
}

function nextStage(p: BerryPatch, g: BerryGrowth): void {
  if (p.stage === BERRY_STAGE.fruit) {
    // baies pas cueillies : elles tombent et le plant repart de la pousse
    p.yield = 0
    p.stage = BERRY_STAGE.sprouted
    p.rating = MAX_RATING
    if (++p.replants >= maxReplants(p.mulch)) Object.assign(p, emptyPatch())
    return
  }
  if (p.stage === BERRY_STAGE.blooming) p.yield = Math.max(2, g.baseYield * p.rating)
  p.stage++
}

/** Fait passer `minutes` minutes sur un plant ; vrai s'il a pu changer. Une durée négative ne fait rien. */
export function advancePatch(p: BerryPatch, minutes: number, growth: GrowthOf): boolean {
  if (!p.berry || p.stage === BERRY_STAGE.none || !p.growing || !(minutes > 0)) return false
  const g = growth(p.berry)
  // Durée d'une vie entière : au-delà, terre vide (évite aussi de boucler des mois)
  const life = stageMinutes(g, p.mulch) * (1 + (3 + fruitStages(p.mulch)) * maxReplants(p.mulch))
  if (minutes >= life) {
    Object.assign(p, emptyPatch())
    return true
  }
  let left = Math.floor(minutes)
  while (p.stage !== BERRY_STAGE.none && left > 0) {
    if (p.mins > left) {
      drain(p, g, left)
      p.mins -= left
      break
    }
    const step = p.mins
    drain(p, g, step)
    nextStage(p, g)
    left -= step
    if (!p.berry) break
    p.mins = stageMinutes(g, p.mulch) * (p.stage === BERRY_STAGE.fruit ? fruitStages(p.mulch) : 1)
  }
  return true
}

/** Met les plants à l'heure `now`. Horloge reculée : rien ne pousse, on repart de la nouvelle heure. Vrai = à sauvegarder. */
export function syncBerries(s: SinnohBerrySave, now: number, growth: GrowthOf): boolean {
  const minutes = Math.floor((now - s.at) / 60000)
  if (minutes < 0) {
    s.at = now
    return true
  }
  if (!minutes) return false
  for (const p of Object.values(s.patches)) advancePatch(p, minutes, growth)
  s.at += minutes * 60000
  return true
}

/** Plant du début de partie : chargé de baies, figé tant qu'il n'a pas été vu. */
export function startPatch(start: BerryStart, growth: GrowthOf): BerryPatch {
  return { ...emptyPatch(), berry: start.berry, stage: BERRY_STAGE.fruit, mins: stageMinutes(growth(start.berry), MULCH.none) * FRUIT_STAGES, yield: start.yield, moisture: MAX_MOISTURE, rating: 3 }
}

/** État d'une partie sans plants enregistrés (neuve ou ancienne). Un plant déjà cueilli (drapeau) reste vide : cueillir vide la terre. */
export function initialBerries(starts: BerryStart[], flags: ReadonlySet<number>, growth: GrowthOf, now: number): SinnohBerrySave {
  const patches: SinnohBerrySave['patches'] = {}
  starts.slice(0, BERRY_PATCHES).forEach((s, i) => {
    if (s.berry >= 1 && s.berry <= BERRY_COUNT && !flags.has(SINNOH_BERRY + i)) patches[i] = startPatch(s, growth)
  })
  return { patches, at: now }
}

// --- Sur la carte ---
/** Apparence d'un plant sur la carte : une par numéro de plant (au-dessus des planches de Sinnoh). */
/** Actions de l'histoire « berry » ; jusqu'à yield : lectures. */
export const BERRY_ASK = { stage: 0, item: 1, mulchItem: 2, soil: 3, yield: 4, mulch: 5, plant: 6, water: 7, harvest: 8, hasBerry: 9 } as const

export const PLANT_LOOK = SINNOH_LOOK + 3000
export const plantPatchOf = (graphicsId: number): number => (graphicsId >= PLANT_LOOK && graphicsId < PLANT_LOOK + BERRY_PATCHES ? graphicsId - PLANT_LOOK : -1)

/** Ce que la carte dessine pour chaque plant (terre vide : absent), et les images nécessaires (PNG). */
export interface SinnohPlantView {
  patches: Record<number, string> // numéro de plant -> clé d'image
  art: Record<string, { soil: string; plant?: string }> // terre ; plant : 2 poses côte à côte
  stepMs: number
}
