export interface WildSlot {
  species: number
  min: number
  max: number
}

export interface WildArea {
  weights?: number[] // chances propres à la table (HeartGold) ; pêche : les mêmes pour chaque canne
  rate: number
  rods?: number[] // consoles DS : chance que ça morde avec chaque canne (rate = la première qui en a une)
  slots: WildSlot[]
  letters?: number[] // Zarbi : lettre de chaque emplacement (salle des Ruines)
  letterPool?: number[] // Zarbi (Platine) : lettres de la salle, à chances égales
}

// Tables sauvages d'une carte (en-tête du jeu : terre, eau, Éclate-Roc, pêche).
export interface WildTables {
  land?: WildArea
  water?: WildArea
  rock?: WildArea
  fish?: WildArea
}

export type WildKind = 'land' | 'water'

// Poids des emplacements, lus dans le code de la ROM FR (tirage Random() % 100) :
// terre 0x8082770 (12 emplacements), eau / Éclate-Roc 0x808282C (5), pêche 0x8082880 (Canne 0-1, Super Canne 2-4, Méga Canne 5-9).
export const LAND_WEIGHTS = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1]
export const WATER_WEIGHTS = [60, 30, 5, 4, 1]
export const ROCK_WEIGHTS = WATER_WEIGHTS
export const ROD_WEIGHTS = { old: [70, 30], good: [60, 20, 20], super: [40, 40, 15, 4, 1] }
export const ROD_FIRST_SLOT = { old: 0, good: 2, super: 5 }
// Sinnoh : cinq emplacements par canne, rangés à la suite (terre et eau : mêmes poids qu'au-dessus).
export const SINNOH_ROD_WEIGHTS = { old: [60, 30, 5, 4, 1], good: [40, 40, 15, 4, 1], super: [40, 40, 15, 4, 1] }
export const SINNOH_ROD_FIRST_SLOT = { old: 0, good: 5, super: 10 }

// Emplacement tiré pour un jet 0..99 (même découpage que le jeu).
export function slotFor(weights: number[], roll100: number): number {
  let acc = 0
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]
    if (roll100 < acc) return i
  }
  return weights.length - 1
}

// Niveau : uniforme entre min et max de l'emplacement (0x808291C, bornes remises dans l'ordre si inversées).
export function levelFor(slot: WildSlot, rand: (n: number) => number): number {
  const lo = Math.min(slot.min, slot.max)
  const hi = Math.max(slot.min, slot.max)
  return lo + rand(hi - lo + 1)
}

// Type de rencontre de la case (bits 24-26 des attributs) et comportement (bits 0-8), rangés ensemble : comportement | type << 9.
export function encTypeOf(attr: number | undefined): number {
  return attr === undefined ? 0 : (attr >> 9) & 7
}
export function terrainOfAttr(attr: number | undefined): number {
  return attr === undefined ? 0 : (attr >> 12) & 0x1f
}
export function behaviorOfAttr(attr: number | undefined): number {
  return attr === undefined ? 0 : attr & 0x1ff
}

// État du tirage au pas (gWildEncounterData de la ROM FR, 0x20386D0) : bonus cumulé (+6), pas depuis la dernière rencontre (+8),
// comportement de la case précédente (+4).
export interface WildStepState {
  buff: number
  steps: number
  prevBehavior: number
}

export function newWildStepState(): WildStepState {
  return { buff: 0, steps: 0, prevBehavior: 0 }
}

// Chargement d'une carte (0x80832F8, appelé au changement de carte) : bonus et compteur de pas remis à zéro.
export function resetWildStep(s: WildStepState): void {
  s.buff = 0
  s.steps = 0
}

// Flûtes : 1 = Blanche (drapeau 0x803, plus de rencontres), 2 = Noire (drapeau 0x804, moins).
export type FluteState = 0 | 1 | 2

export interface WildStepInput {
  attr: number | undefined // comportement | type << 9 de la case atteinte
  land?: number // taux de la table terre de la carte
  water?: number // taux de la table eau
  flute: FluteState
  repel: boolean // Repousse actif (variable 0x4020 non nulle)
}

// Pas minimum avant une rencontre « garantie » au contrôle d'attente (0x8083270) : 0 si taux >= 80, 8 si < 10, sinon 8 - taux / 10.
export function baseCooldown(rate: number): number {
  if (rate >= 80) return 0
  if (rate < 10) return 8
  return 8 - Math.floor(rate / 10)
}

// Un pas sur une case. Renvoie le type de table à tirer si le jeu lance une rencontre (avant le contrôle du Repousse), sinon null.
// Logique de la ROM FR : 0x80833D4 (contrôle au pas) -> 0x8083308 (attente) puis 0x8082CE0 (rencontre standard)
// -> 0x8082BF0 (test du taux) -> 0x8082BC4 (Random() % 1600 < taux) ; échec -> 0x8083434 (bonus).
// rand(n) : entier aléatoire 0..n-1.
export function wildStep(s: WildStepState, input: WildStepInput, rand: (n: number) => number): { kind: WildKind; rate: number } | null {
  const type = encTypeOf(input.attr)
  const beh = behaviorOfAttr(input.attr)
  const kind: WildKind | null = type === 1 ? 'land' : type === 2 ? 'water' : null
  const rate = kind === 'land' ? input.land : kind === 'water' ? input.water : undefined
  const prev = s.prevBehavior
  s.prevBehavior = beh
  if (!kind || rate === undefined) return null
  // 1. attente (0x8083308) : passe d'office après N pas, sinon 5 % par pas
  let minSteps = baseCooldown(rate) * 256
  let pct = 5 * 256
  if (input.flute === 1) {
    minSteps -= minSteps >> 1
    pct = (pct >> 1) + 5 * 256
  } else if (input.flute === 2) {
    minSteps <<= 1
    pct >>= 1
  }
  minSteps >>= 8
  pct >>= 8
  if (s.steps < minSteps) {
    s.steps = (s.steps + 1) & 0xff
    if (rand(100) >= pct) return null
  }
  // 2. changement de comportement de case (herbe <-> chemin...) : 40 % des pas sont ignorés (0x8082CBC : Random() % 100 < 60 pour continuer)
  if (prev !== beh && rand(100) >= 60) return null
  // 3. test du taux (0x8082BF0) : taux × 16 + bonus × 16 / 200, flûtes, plafond 1600
  if (rateTest(rate, s.buff, input.flute, 1600, rand)) return { kind, rate }
  wildMissed(s, rate, input.repel)
  return null
}

// Test du taux : taux × 16 + bonus × 16 / 200, flûtes, plafond max, tirage Random() % max. Plafond 1600 en Rouge Feu ;
// Émeraude : plafond 2880 et pas de bonus. Sert aussi aux rochers cassés (RockSmashWildEncounter, talent ignoré).
export function rateTest(rate: number, buff: number, flute: FluteState, max: number, rand: (n: number) => number): boolean {
  let r = rate * 16 + Math.floor((buff * 16) / 200)
  if (flute === 1) r += r >> 1
  else if (flute === 2) r >>= 1
  if (r > max) r = max
  return rand(max) < r
}

// Rencontre ratée après le test du taux (taux pas atteint, ou Repousse) : 0x8083434, le bonus grandit du taux de la carte
// sauf si un Repousse est actif (bonus remis à 0).
export function wildMissed(s: WildStepState, rate: number, repelActive: boolean): void {
  s.buff = repelActive ? 0 : (s.buff + rate) & 0xffff
}

// Combat lancé (0x80833D4) : bonus et compteur de pas remis à zéro.
export function wildStarted(s: WildStepState): void {
  s.buff = 0
  s.steps = 0
}

// Multiplicateur des flûtes côté jeu (1,5 Blanche / 0,5 Noire) -> état de la ROM.
export function fluteFromRate(mult: number): FluteState {
  return mult > 1 ? 1 : mult < 1 ? 2 : 0
}
