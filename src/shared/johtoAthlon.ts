// Pokéathlon : règles pures (étoiles de performance, points, records, prix du jour).

/** Rang des cinq performances dans les calculs : Force, Technique, Vitesse, Saut, Endurance. */
export const ATHLON_STATS = ['power', 'skill', 'speed', 'jump', 'stamina'] as const
export type AthlonStat = (typeof ATHLON_STATS)[number]

/** Base et bornes d'une espèce (étoiles), lues dans la ROM, dans l'ordre de ATHLON_STATS. */
export interface AthlonBase {
  base: number
  lo: number
  hi: number
}

export const ATHLON_POINTS_MAX = 99999 // supposé (décompilation)

export interface AthlonSave {
  points?: number
  records?: Record<number, number> // numéro de relevé des scripts -> valeur
  day?: number // jour des prix déjà pris
  bought?: number[] // rangs de la boutique du jour déjà pris
  medals?: Record<number, number> // espèce -> cinq médailles (bit n = ATHLON_STATS[n])
  cards?: number[] // Cartes Mémo achetées (0 = la première)
  courses?: Record<number, number[]> // parcours (0 à 4) -> cinq meilleurs scores
}

export interface AthlonPrize {
  item: number // numéro d'objet DS
  price: number
}

const digit = (n: number, i: number): number => Math.floor(n / 10 ** i) % 10

/** Écart du jour : la nature, plus un hasard fixé par la personnalité et le jour du mois. */
export function dailyMod(natureMods: number[], pid: number, day: number, stat: number): number {
  const mixed = digit(pid >>> 0, stat) + (day + (7 - stat)) * (day + (stat + 3))
  return natureMods[stat] + 2 * digit(mixed, 0) - 9
}

/** Étoiles gagnées ou perdues selon l'écart (seuils supposés). */
export function modStars(score: number): number {
  const i = [-120, -80, -40, -15, 14, 39, 79, 119].findIndex((max) => score <= max)
  return i < 0 ? 4 : i - 4
}

/** Étoiles du jour des cinq performances ; `juice` : bonus du jus, aucun par défaut. */
export function athlonStars(bases: AthlonBase[], natureMods: number[], pid: number, day: number, juice: number[] = []): number[] {
  return bases.map((s, i) => Math.min(s.hi, Math.max(s.lo, s.base + modStars(dailyMod(natureMods, pid, day, i) + (juice[i] ?? 0)))))
}

export const athlonPoints = (save: AthlonSave | undefined): number => save?.points ?? 0

export function addPoints(save: AthlonSave, amount: number): void {
  save.points = Math.max(0, Math.min(ATHLON_POINTS_MAX, athlonPoints(save) + amount))
}

export function addRecord(save: AthlonSave, id: number, amount: number): void {
  const records = (save.records ??= {})
  records[id] = Math.max(0, Math.min(0xffff, (records[id] ?? 0) + amount))
}

/** Rangs de la boutique déjà pris aujourd'hui. */
export const boughtToday = (save: AthlonSave | undefined, today: number): number[] => (save?.day === today ? save.bought ?? [] : [])

/** Achat d'un prix du jour : 1 fait, 0 pas assez de points, 2 déjà pris. */
export function buyPrize(save: AthlonSave, today: number, rank: number, price: number): 0 | 1 | 2 {
  const taken = boughtToday(save, today)
  if (taken.includes(rank)) return 2
  if (athlonPoints(save) < price) return 0
  addPoints(save, -price)
  save.day = today
  save.bought = [...taken, rank]
  return 1
}

// Médailles : une par espèce et par performance. Remplies par les épreuves.
export const ATHLON_SPECIES = 493

/** Donne la médaille `stat` (rang dans ATHLON_STATS) à l'espèce ; vrai si elle est nouvelle. */
export function addMedal(save: AthlonSave, species: number, stat: number): boolean {
  if (!Number.isInteger(species) || species < 1 || species > ATHLON_SPECIES) return false
  if (!Number.isInteger(stat) || stat < 0 || stat >= ATHLON_STATS.length) return false
  const medals = (save.medals ??= {})
  const had = medals[species] ?? 0
  medals[species] = had | (1 << stat)
  return medals[species] !== had
}

/** Médailles d'une espèce, une par performance dans l'ordre de ATHLON_STATS. */
export const medalsOf = (save: AthlonSave | undefined, species: number): boolean[] =>
  ATHLON_STATS.map((_, i) => (((save?.medals?.[species] ?? 0) >> i) & 1) === 1)

/** Nombre total de médailles gagnées. */
export const medalCount = (save: AthlonSave | undefined): number =>
  Object.keys(save?.medals ?? {}).reduce((n, species) => n + medalsOf(save, Number(species)).filter(Boolean).length, 0)
