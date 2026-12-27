// Les entrées en combat de HeartGold, rangées par le numéro d'effet du jeu (0 à 46).
import type { Film } from '../tasks'
import type { HgTables, Scene } from '../types'
import { leaderHg } from './leader'
import { leagueHg } from './league'
import { legendHg } from './legend'
import { rocketHg } from './rocket'
import { trainerHg } from './trainer'
import { cave, land, water, type HgWildTables } from './wild'

export interface HgPlaceTables extends HgTables, HgWildTables {
  columns: number[]
}

export function hgFilm(s: Scene, effect: number, tables: HgTables): Film {
  if (effect >= 12 && effect <= 27) return leaderHg(s, effect, tables)
  if (effect >= 28 && effect <= 33) return leagueHg(s, effect, tables)
  if (effect >= 39 && effect <= 44) return rocketHg(s, effect, tables)
  if ((effect >= 34 && effect <= 36) || effect >= 45) return legendHg(s, effect, tables)
  const t = tables as HgPlaceTables
  if (effect <= 1) return land(s, effect === 1, t)
  if (effect <= 3) return water(s, effect === 3)
  if (effect <= 5) return cave(s, effect === 5, t)
  return trainerHg(s, effect, t.columns)
}
