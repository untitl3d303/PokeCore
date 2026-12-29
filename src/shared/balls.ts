// {#Ball}s en plus des quatre de base : clés du Sac, numéros d'objet et taux, pour les trois générations jouées
// (3e : Kanto et Hoenn ; 4e : Sinnoh et Johto ; 5e : Unys). Les taux de la 3e sont comparés à la ROM (gbaBallThrow.test).
import { BALL_IDS } from './catch'
import { JOHTO_BALLS, SPORT } from './johtoBalls'
import { DS_ITEM_BASE } from './sinnohItems'

const DUSK = `item:${DS_ITEM_BASE + 13}`
const HEAL = `item:${DS_ITEM_BASE + 14}`
const QUICK = `item:${DS_ITEM_BASE + 15}`
const CHERISH = `item:${DS_ITEM_BASE + 16}`

/** Clé du Sac -> numéro d'objet (nom et icône). */
export const EXTRA_BALLS: Record<string, number> = {
  netball: 6, diveball: 7, nestball: 8, repeatball: 9, timerball: 10, luxuryball: 11, premierball: 12,
  [DUSK]: DS_ITEM_BASE + 13, [HEAL]: DS_ITEM_BASE + 14, [QUICK]: DS_ITEM_BASE + 15, [CHERISH]: DS_ITEM_BASE + 16,
  ...JOHTO_BALLS // HeartGold : les Balls de Fargas et celle du concours d'insectes (taux : shared/johtoBalls)
}

export const isHealBall = (ball: string): boolean => ball === HEAL

export interface BallContext {
  dark: boolean // nuit ou grotte
  water: boolean // rencontre sur l'eau ou à la canne
  gen?: 3 // Kanto et Hoenn (absent : 4e génération ; la 5e a `gen5`)
  underwater?: boolean // 3e génération : combat sous l'eau (seul cas de la Scuba {#Ball})
  owned?: readonly number[] // numéros capturés : relu pour le monstre visé (deux sauvages)
  caught: boolean // espèce déjà capturée
  fishing?: boolean // rencontre à la canne (Appât Ball)
  gen5?: import('./unysBattle').Gen5Catch // Unys : règles de la 5e génération
}

export interface BallTarget {
  turn: number // 1 au premier tour
  level: number
  types: readonly string[]
  species?: number // numéro national
}

/** Multiplicateur d'une de ces {#Ball}s ; undefined = pas l'une d'elles. */
export function ballBonus(ball: string, c: BallContext, t: BallTarget): number | undefined {
  if (!(ball in EXTRA_BALLS)) return undefined
  const five = !!c.gen5
  if (ball === 'netball') return t.types.some((x) => x === 'Water' || x === 'Bug') ? 3 : 1
  // la 3e génération ne compte que le fond de la mer ; ensuite, la surface et la pêche
  if (ball === 'diveball') return (c.gen === 3 ? c.underwater : c.water) ? 3.5 : 1
  if (ball === 'nestball') {
    if (five) return t.level < 30 ? Math.min(40, 41 - t.level) / 10 : 1
    return Math.max(10, 40 - t.level) / 10
  }
  if (ball === 'repeatball') return (c.owned && t.species !== undefined ? c.owned.includes(t.species) : c.caught) ? 3 : 1
  // dixièmes entiers, comme le jeu : +0,1 par tour passé (+0,3 en 5e génération), × 4 au plus
  if (ball === 'timerball') return Math.min(40, 10 + Math.max(0, t.turn - 1) * (five ? 3 : 1)) / 10
  if (ball === DUSK) return c.dark ? 3.5 : 1
  if (ball === QUICK) return t.turn <= 1 ? (five ? 5 : 4) : 1
  if (ball === SPORT) return 1.5
  return 1
}

/** Numéro de {#Ball} du jeu DS pour une clé du Sac : 1 à 16, Fargas et Compét' 17 à 24 ; 0 = inconnue. */
export function ballNumber(key: string): number {
  const named = NAMED_BALLS.indexOf(key)
  if (named >= 0) return named + 1
  const ds = key.startsWith('item:') ? Number(key.slice(5)) - DS_ITEM_BASE : 0
  if (ds >= 13 && ds <= 16) return ds
  return ds >= 492 && ds <= 499 ? ds - 475 : 0
}

// les douze premières dans l'ordre des objets ; les quatre suivantes aussi par leur nom (objets de Platine)
const NAMED_BALLS = ['masterball', 'ultraball', 'greatball', 'pokeball', 'safariball', 'netball', 'diveball', 'nestball',
  'repeatball', 'timerball', 'luxuryball', 'premierball', 'duskball', 'healball', 'quickball', 'cherishball']

/** {#Ball}s proposées par le menu de combat : les quatre de base, puis les autres, tant qu'il en reste. */
export function menuBalls(view: { wild?: boolean; balls: Record<string, number>; extraBalls?: { id: string }[] }): [string, number][] {
  if (!view.wild) return []
  return [...BALL_IDS, ...(view.extraBalls ?? []).map((b) => b.id)].filter((id) => (view.balls[id] ?? 0) > 0).map((id) => [id, view.balls[id]])
}

export { CHERISH, DUSK, HEAL, QUICK }
