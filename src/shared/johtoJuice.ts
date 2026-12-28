// Jus de Noigrumes (HeartGold), règles pures : Shaker, mélange, pas, gorgées et bonus aux performances.
// Goûts dans l'ordre des performances : épicé, acide, sec, amer, sucré. Le tableau des goûts est lu dans la ROM.
import { itemFromDs } from './sinnohItems'

export const JUICE_BOX_DS = 468 // Boîte Noigrume
export const JUICE_BOX_KEY = `item:${itemFromDs(JUICE_BOX_DS)}`
export const SHAKER_FLAG = 997 // drapeau « Shaker reçu » (supposé, script du Dôme)
export const JUICE_SLOTS = 5
export const JUICE_STEPS = 100 // pas de marche avant que le jus soit prêt
export const JUICE_SERVINGS = 3
const WHITE = 5
const BLACK = 6
const FLAVOR_MAX = 63
const TOTAL_MAX = 100

export interface Juice {
  flavors: number[] // cinq goûts
  mellow: number // onctuosité, 0 à 255
}

export interface JuiceSave {
  colors?: number[] // Noigrumes dans le Shaker (0 à 6)
  walked?: number // pas depuis le dernier Noigrume mis
  rest?: number // pas qui n'ont pas encore compté pour l'onctuosité
  mellow?: number
  flavors?: number[]
  servings?: number
  day?: number // dernier jour compté
  mods?: Record<string, number[]> // uid -> bonus des cinq performances
}

const flavorsOf = (j: JuiceSave): number[] => Array.from({ length: 5 }, (_, i) => j.flavors?.[i] ?? 0)

/** Rangs des goûts, du plus fort au plus faible ; à égalité, le premier de la liste. */
export const flavorOrder = (flavors: number[]): number[] => [0, 1, 2, 3, 4].sort((a, b) => flavors[b] - flavors[a] || a - b)

export const juiceStrength = (flavors: number[]): number => Math.min(TOTAL_MAX, flavors.reduce((n, f) => n + f, 0))

/** 0 = sans goût, sinon 1 + goût dominant. */
export const juiceType = (flavors: number[]): number => (flavors.some((f) => f > 0) ? flavorOrder(flavors)[0] + 1 : 0)

/** Prix d'un jus du comptoir. */
export const juicePrice = (base: number, flavors: number[]): number => Math.max(100, Math.min(5000, Math.floor(base / 10) + 2 * juiceStrength(flavors)))

/** Mélange les Noigrumes un à un dans le jus déjà là. `table` : [couleur][goût]. */
export function mixJuice(juice: Juice, colors: number[], table: number[][]): Juice {
  const f = [...juice.flavors]
  let mellow = juice.mellow
  for (const color of colors.slice(0, JUICE_SLOTS)) {
    const [first, second] = flavorOrder(f)
    let clash = false
    let total = 0
    let max = 0
    let maxAt = 0
    for (let i = 0; i < 5; i++) {
      const delta = table[color]?.[i] ?? 0
      const old = f[i]
      if (delta > 0 && f[first] > 0 && first !== i && f[second] > 0 && second !== i) clash = true
      const next = Math.max(0, Math.min(FLAVOR_MAX, old + delta))
      if ((color === BLACK || next <= old) && next > max) {
        max = next
        maxAt = i
      }
      f[i] = next
      total += next
    }
    if (clash) mellow = Math.max(0, mellow - 10)
    if (color !== WHITE && total > TOTAL_MAX) f[maxAt] = Math.max(0, f[maxAt] - (total - TOTAL_MAX))
  }
  return { flavors: f, mellow }
}

/** Ajoute un Noigrume ; faux si le Shaker est plein. La secousse repart de zéro. */
export function addApricorn(j: JuiceSave, color: number): boolean {
  const colors = j.colors ?? []
  if (colors.length >= JUICE_SLOTS || color < 0 || color > BLACK) return false
  if (!colors.length && !j.servings) j.rest = 0
  j.colors = [...colors, color]
  j.walked = 0
  return true
}

/** Un pas de marche ; vrai si le Shaker ou le jus a changé. */
export function juiceStep(j: JuiceSave, table: number[][] | null): boolean {
  const shaking = !!j.colors?.length
  if (!shaking && !j.servings) return false
  j.rest = (j.rest ?? 0) + 1
  if (j.rest >= JUICE_STEPS) {
    j.rest = 0
    j.mellow = Math.min(255, (j.mellow ?? 0) + 1)
  }
  if (shaking) {
    j.walked = Math.min(JUICE_STEPS, (j.walked ?? 0) + 1)
    if (j.walked >= JUICE_STEPS && table) {
      const mixed = mixJuice({ flavors: flavorsOf(j), mellow: j.mellow ?? 0 }, j.colors!, table)
      j.flavors = mixed.flavors
      j.mellow = mixed.mellow
      j.servings = JUICE_SERVINGS
      j.colors = []
      j.walked = 0
    }
  }
  return true
}

/** Chaque jour qui passe ajoute 10 à l'onctuosité d'un jus prêt. */
export function juiceDays(j: JuiceSave, today: number): void {
  if (j.servings && j.day !== undefined && today > j.day) j.mellow = Math.min(255, (j.mellow ?? 0) + 10 * (today - j.day))
  if (j.day === undefined || today > j.day) j.day = today
}

/** Une gorgée de moins ; à la dernière, le jus est vidé. */
export function takeServing(j: JuiceSave): boolean {
  if (!j.servings) return false
  if (--j.servings === 0) {
    j.flavors = undefined
    if (!j.colors?.length) j.mellow = 0
  }
  return true
}

/** Bonus laissés par un jus bu : les deux goûts forts montent, le plus faible baisse (moins si le jus est onctueux). */
export function drinkMods(juice: Juice): number[] {
  const order = flavorOrder(juice.flavors)
  const [a, b] = order
  const va = juice.flavors[a]
  const vb = juice.flavors[b]
  const mods = [0, 0, 0, 0, 0]
  mods[a] = Math.floor(va * 1.5) + (va ? 10 : 0)
  mods[b] = Math.floor(vb * 1.5)
  const rate = juice.mellow >= 255 ? 0.1 : juice.mellow >= 200 ? 0.2 : 1 - Math.floor(juice.mellow / 25) * Math.fround(0.1)
  mods[order[4]] -= Math.floor(Math.fround((va + vb) * Math.fround(rate)))
  return mods.map((m) => Math.max(-127, Math.min(127, m)))
}

/** Numéros des phrases de dégustation (banque de la Boîte Noigrume) ; correspondance supposée. */
export function tasteLines(flavors: number[]): number[] {
  const order = flavorOrder(flavors)
  const count = flavors.filter((f) => f > 0).length
  if (!count) return [131]
  if (count >= 4 && flavors[order[0]] - flavors[order[3]] <= 12) return [129]
  const level = (v: number, steps: number[]): number => steps.filter((s) => v > s).length
  const lines = [56 + order[0] * 6 + level(flavors[order[0]], [0, 20, 30, 40, 50, 62]) - 1]
  if (count >= 2) lines.push(86 + order[1] * 4 + level(flavors[order[1]], [0, 20, 30, 40]) - 1)
  if (count >= 3) lines.push(106 + order[2] * 3 + level(flavors[order[2]], [0, 10, 20]) - 1)
  return lines
}

/** Phrase d'état du Shaker : 0 = vide. */
export const shakeLine = (j: JuiceSave): number => (!j.colors?.length ? 0 : (j.walked ?? 0) < 50 ? 29 : (j.walked ?? 0) < 80 ? 30 : 31)

/** Ce que la fenêtre montre de la Boîte Noigrume. */
export interface JuiceView {
  png: string
  pages?: string[] // écrans du Dôme (données, médailles, records)
  names: string[] // les sept Noigrumes
  stock: number[]
  shaker: boolean // le Shaker a été reçu
  servings: number
  message: string
  labels: { close: string; use: string; taste: string; cancel: string }
}
