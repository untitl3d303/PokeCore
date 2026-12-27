// HeartGold : rival (effet 28, écran des Champions), Conseil 4 (29 à 32) et Maître (33).
import { league } from '../league'
import type { Film } from '../tasks'
import type { HgTables, Scene } from '../types'
import { leaderHg, shaken, type HgVsTables } from './leader'

export function* leagueHg(s: Scene, effect: number, tables: HgTables): Film {
  if (effect === 28) return yield* leaderHg(s, effect, tables)
  const t = tables as HgVsTables
  yield* shaken(league(s, t.league[effect - 29].shake, { bandShift: t.bandShift, burst: t.burst }), t.vsShake)
}
