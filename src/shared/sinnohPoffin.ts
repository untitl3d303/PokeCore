// Poffins de Sinnoh : calcul de la cuisson, type, niveau et effet d'un Poffin mangé. Pur, le seul hasard (Poffin raté)
// est injecté. L'écran de cuisson fournira la durée, les brûlures et les débordements (voir stirStep).
import type { Rng } from './catch'
import { CONDITION_KEYS, MAX_CONDITION, MAX_SHEEN, flavorRelation, type ConditionKey, type Conditions } from './pokeblock'

export type Flavors = [number, number, number, number, number] // épicé, sec, sucré, amer, acide

export interface Poffin {
  type: number // 0 à 28 : numéro du nom dans la ROM
  flavors: Flavors
  smoothness: number // lissé : monte le lustre
}

// 0 à 24 : saveur dominante x 5 + seconde (les deux égales : une seule saveur)
export const POFFIN_TYPE = { rich: 25, overripe: 26, foul: 27, mild: 28 } as const
export const POFFIN_TYPES = 29
export const POFFIN_MAX = 100 // places de la Boîte à Poffins
export const LEVEL_MAX = 99
const MILD_FROM = 50
const MIN_SMOOTHNESS = 15
const FULL_TIME = 1800 // images (30 par seconde) : une cuisson d'une minute garde les saveurs telles quelles
const TOGETHER_RATE = [0, 1, 5, 10] // selon le nombre de cuisiniers (1 à 4)

export interface CookBerry {
  id: number // numéro de baie : deux cuisiniers avec la même baie = Poffin raté
  flavors: Flavors
  smoothness: number
}

export interface CookRun {
  frames: number // durée de la cuisson en images
  burns: number // brûlures
  spills: number // débordements
  together?: number // à plusieurs : images passées à touiller ensemble (0 seul)
}

export interface CookResult {
  poffin: Poffin
  level: number
  count: number // Poffins reçus par chaque cuisinier : un par cuisinier
}

// Poffin raté : trois saveurs différentes tirées au hasard, à 2.
function foulPoffin(smoothness: number, rng: Rng): Poffin {
  const flavors: Flavors = [0, 0, 0, 0, 0]
  const left = [0, 1, 2, 3, 4]
  for (let i = 0; i < 3; i++) flavors[left.splice(Math.floor(rng() * left.length), 1)[0]] = 2
  return { type: POFFIN_TYPE.foul, flavors, smoothness }
}

/** Poffin à partir de saveurs finales (cuisson, ou don d'un personnage). */
export function makePoffin(flavors: Flavors, smoothness: number, rng: Rng, foul = false): Poffin {
  const present = flavors.flatMap((v, i) => (v ? [i] : []))
  if (foul || !present.length) return foulPoffin(smoothness, rng)
  const [a, b] = present
  let type: number
  if (present.length === 1) type = a * 6
  else if (present.length === 2) type = flavors[a] >= flavors[b] ? a * 5 + b : b * 5 + a
  else type = present.length === 3 ? POFFIN_TYPE.rich : POFFIN_TYPE.overripe
  if (flavors.some((v) => v >= MILD_FROM)) type = POFFIN_TYPE.mild
  return { type, flavors: [...flavors], smoothness }
}

export function poffinLevel(p: Poffin): number {
  const group = Math.floor(p.type / 5)
  return Math.min(LEVEL_MAX, group < 5 ? p.flavors[group] : Math.max(...p.flavors))
}

/** Cuisson : `berries` = une baie par cuisinier (1 à 4). */
export function cookPoffin(berries: CookBerry[], run: CookRun, rng: Rng): CookResult {
  const n = berries.length
  if (n < 1 || n > 4) throw new Error('1 à 4 baies')
  const sum = [0, 1, 2, 3, 4].map((i) => berries.reduce((t, b) => t + b.flavors[i], 0))
  const diff = sum.map((v, i) => v - sum[(i + 1) % 5])
  const negatives = diff.filter((v) => v < 0).length
  const twin = new Set(berries.map((b) => b.id)).size < n
  const frames = Math.max(1, run.frames)
  const percent = Math.floor((Math.floor((FULL_TIME * 1000) / frames) + 5) / 10) // vite = plus de saveur
  const flavors = diff.map((v) => {
    const scaled = (v - negatives) * percent
    const rounded = Math.trunc((scaled % 100 >= 50 ? scaled + 100 : scaled) / 100)
    return Math.max(0, rounded - run.burns - run.spills) & 0xff
  }) as Flavors
  let smoothness = Math.floor(berries.reduce((t, b) => t + b.smoothness, 0) / n) - n
  if (n > 1) smoothness -= Math.min(10, Math.floor((Math.floor((run.together ?? 0) / 6) * TOGETHER_RATE[n - 1]) / 10))
  const poffin = makePoffin(flavors, Math.max(MIN_SMOOTHNESS, smoothness), rng, twin || negatives >= 4)
  return { poffin, level: poffinLevel(poffin), count: n }
}

/** Range `count` Poffins ; faux si la Boîte s'est remplie avant la fin. */
export function addPoffins(box: Poffin[], p: Poffin, count: number): boolean {
  for (let i = 0; i < count; i++) {
    if (box.length >= POFFIN_MAX) return false
    box.push({ ...p, flavors: [...p.flavors] })
  }
  return true
}

// --- Marmite : brûlures et débordements, image par image ---
export const STIR_FAST = 3640 // vitesse maximale : la pâte déborde
export const STIR_SLOW = 910 // trop lent : la pâte brûle

export interface Stir {
  burns: number
  spills: number
  fast: number // images à pleine vitesse pas encore comptées
  slow: number // images trop lentes pas encore comptées
  smoking: boolean // premier avertissement de brûlé donné
}
export const newStir = (): Stir => ({ burns: 0, spills: 0, fast: 0, slow: 0, smoking: false })

/** Une image de cuisson. `speed` : vitesse signée de la cuillère ; `phase` 0 à 2 (pas de débordement en dernière). */
export function stirStep(s: Stir, speed: number, phase: number): void {
  const v = Math.abs(speed)
  if (phase !== 2 && v >= STIR_FAST) {
    if (++s.fast >= 30) {
      s.spills = Math.min(9999, s.spills + 1)
      s.fast = 0
    }
    s.smoking = false
  } else if (v <= STIR_SLOW) {
    if (++s.slow >= 90) {
      s.slow = 0
      if (s.smoking) s.burns = Math.min(9999, s.burns + 1)
      s.smoking = true
    }
  } else s.smoking = false
}

// --- Manger un Poffin ---
/** 1 : il aime, -1 : il n'aime pas, 0 : indifférent. */
export function poffinTaste(nature: number, p: Poffin): number {
  const at = (rel: number): number => p.flavors.reduce((t, v, i) => (flavorRelation(nature, i) === rel ? v : t), 0)
  return Math.sign(at(1) - at(-1))
}

export interface EatResult {
  refused: boolean // lustre plein : rien ne change
  taste: number
  conditions: Conditions
  changes: Record<ConditionKey, number>
  friendship: number
}

// La saveur aimée compte 1,1 fois, la saveur détestée 0,9 fois (calcul en simple précision, coupé à l'entier).
export function eatPoffin(cond: Conditions, friendship: number, nature: number, p: Poffin): EatResult {
  const taste = poffinTaste(nature, p)
  const changes = { cool: 0, beauty: 0, cute: 0, smart: 0, tough: 0 }
  const conditions = { ...cond }
  if (cond.sheen >= MAX_SHEEN) return { refused: true, taste, conditions, changes, friendship }
  CONDITION_KEYS.forEach((key, i) => {
    const rel = flavorRelation(nature, i)
    const gain = rel ? Math.trunc(Math.fround(p.flavors[i] * Math.fround(rel > 0 ? 1.1 : 0.9))) & 0xff : p.flavors[i]
    conditions[key] = Math.min(MAX_CONDITION, cond[key] + gain)
    changes[key] = conditions[key] - cond[key]
  })
  conditions.sheen = Math.min(MAX_SHEEN, cond.sheen + p.smoothness)
  return { refused: false, taste, conditions, changes, friendship: Math.min(255, friendship + 1) }
}
