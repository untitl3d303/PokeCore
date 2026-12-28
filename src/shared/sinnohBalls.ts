// Balls vendues ou trouvées à Sinnoh en plus des quatre de base : clés du Sac et taux de la 4e génération.
// Seulement à Sinnoh : sans contexte, le combat et son menu restent ceux des autres régions.
import { JOHTO_BALLS, SPORT } from './johtoBalls'
import { DS_ITEM_BASE } from './sinnohItems'

const DUSK = `item:${DS_ITEM_BASE + 13}`
const HEAL = `item:${DS_ITEM_BASE + 14}`
const QUICK = `item:${DS_ITEM_BASE + 15}`
const CHERISH = `item:${DS_ITEM_BASE + 16}`

/** Clé du Sac -> numéro d'objet (nom et icône). */
export const SINNOH_BALLS: Record<string, number> = {
  netball: 6, diveball: 7, nestball: 8, repeatball: 9, timerball: 10, luxuryball: 11, premierball: 12,
  [DUSK]: DS_ITEM_BASE + 13, [HEAL]: DS_ITEM_BASE + 14, [QUICK]: DS_ITEM_BASE + 15, [CHERISH]: DS_ITEM_BASE + 16,
  ...JOHTO_BALLS // HeartGold : les Balls de Fargas et celle du concours d'insectes (taux : shared/johtoBalls)
}

export const isHealBall = (ball: string): boolean => ball === HEAL

export interface BallContext {
  dark: boolean // nuit ou grotte
  water: boolean // rencontre sur l'eau ou à la canne
  caught: boolean // espèce déjà capturée
  fishing?: boolean // rencontre à la canne (Appât Ball)
  gen5?: import('./unysBattle').Gen5Catch // Unys : règles de la 5e génération
}

export interface BallTarget {
  turn: number // 1 au premier tour
  level: number
  types: readonly string[]
}

/** Multiplicateur d'une de ces Balls ; undefined = pas l'une d'elles. */
export function sinnohBonus(ball: string, c: BallContext, t: BallTarget): number | undefined {
  if (!(ball in SINNOH_BALLS)) return undefined
  if (ball === 'netball') return t.types.some((x) => x === 'Water' || x === 'Bug') ? 3 : 1
  if (ball === 'diveball') return c.water ? 3.5 : 1
  if (ball === 'nestball') return Math.max(1, (40 - t.level) / 10)
  if (ball === 'repeatball') return c.caught ? 3 : 1
  if (ball === 'timerball') return Math.min(4, 1 + Math.max(0, t.turn - 1) / 10)
  if (ball === DUSK) return c.dark ? 3.5 : 1
  if (ball === QUICK) return t.turn <= 1 ? 4 : 1
  if (ball === SPORT) return 1.5
  return 1
}

export { CHERISH, DUSK, HEAL, QUICK }
