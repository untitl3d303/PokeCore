// Règles de combat de la 5e génération qui ne sont pas dans le simulateur : expérience, capture, décor.
import { BALL_BONUS, type CatchInput, type CatchResult, type Rng } from './catch'
import { QUICK } from './sinnohBalls'

/** Décor de combat d'Unys rangé dans un « terrain » : 1000 + type de lieu × 32 + terrain de la ROM. */
export const UNYS_BG = {
  base: 1000,
  water: 6,
  open: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10], // lieux où la nuit compte
  pack: (bg: number, terrain: number): number => 1000 + bg * 32 + terrain,
  is: (n: number): boolean => n >= 1000 && n < 1000 + 32 * 32,
  unpack: (n: number): { bg: number; terrain: number } => ({ bg: (n - 1000) >> 5, terrain: (n - 1000) & 31 })
}
export const DUSK_ANY_HOUR = [4, 5] // grottes

/** Expérience de base : rendement × niveau / 5. */
export const unysBaseExp = (expYield: number, level: number): number => Math.floor((expYield * level) / 5)

/** Part d'un monstre selon son niveau et celui du vaincu : plus on est fort, moins on gagne. */
export const unysScaledExp = (exp: number, level: number, foeLevel: number, lucky = false): number => {
  const n = Math.floor((exp * Math.floor((2 * foeLevel + 10) ** 2.5)) / Math.floor((foeLevel + level + 10) ** 2.5)) + 1
  return lucky ? Math.floor((n * 3) / 2) : n
}

export interface Gen5Catch {
  darkGrass: boolean
  owned: number // espèces capturées
}

// Espèces capturées (plus de) -> facteur ; le plus grand seuil d'abord
const DARK_GRASS_CATCH: [number, number][] = [[600, 1], [450, 0.9], [300, 0.8], [150, 0.7], [30, 0.5], [-1, 0.3]]
const CRITICAL: [number, number][] = [[600, 2.5], [450, 2], [300, 1.5], [150, 1], [30, 0.5], [-1, 0]]
const step = (table: [number, number][], owned: number): number => table.find(([n]) => owned > n)![1]

/** Balls dont le taux change en 5e génération ; undefined = celui des autres régions. */
export function unysBallBonus(ball: string, turn: number, level: number): number | undefined {
  if (ball === 'timerball') return Math.min(4, 1 + Math.max(0, turn - 1) * 0.3)
  if (ball === QUICK) return turn <= 1 ? 5 : 1
  if (ball === 'nestball') return level < 30 ? Math.min(40, 41 - level) / 10 : 1
  return undefined
}

/** Lancer : sommeil et gel × 2,5, trois secousses au plus, capture critique (une seule secousse). */
export function unysCatch(input: CatchInput, g: Gen5Catch, rng: Rng): CatchResult & { critical?: boolean } {
  if (input.ball === 'masterball') return { caught: true, shakes: 3 }
  const max = Math.max(1, input.maxHp)
  const hp = Math.max(1, Math.min(input.hp, max))
  const status = input.status === 'slp' || input.status === 'frz' ? 2.5 : input.status ? 1.5 : 1
  const ground = g.darkGrass ? step(DARK_GRASS_CATCH, g.owned) : 1
  const value = ((3 * max - 2 * hp) * ground * input.catchRate * (input.bonus ?? BALL_BONUS[input.ball] ?? 1) * status) / (3 * max)
  const critical = Math.floor(rng() * 256) < Math.floor((Math.min(255, value) * step(CRITICAL, g.owned)) / 6)
  const count = critical ? 1 : 3
  if (value >= 255) return { caught: true, shakes: count, critical }
  const limit = Math.floor(65536 / Math.sqrt(Math.sqrt(255 / value)))
  for (let i = 0; i < count; i++) if (Math.floor(rng() * 65536) >= limit) return { caught: false, shakes: i, critical }
  return { caught: true, shakes: count, critical }
}
