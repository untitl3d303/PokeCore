import { translateHgss } from '../../hgss/hgssOps'
import { translateJohto } from '../../hgss/ops'
import { translateBerries } from './berries'
import { translateFashion } from './contest'
import { translateContestHall } from './contestHall'
import { translateExtras } from './extras'
import { translateField } from './field'
import { translateFrontier } from './gen4FrontierOps'
import { translateItems } from './items'
import { translateLegends } from './legends'
import { translatePoffins } from './poffins'
import { translateScenes } from './scenes'
import { translateSeals } from './seals'
import { translateSound } from './sound'
import { translateStory } from './story'
import { translateVoyages } from './voyages'
import type { Translate } from './types'

/** Essaie chaque sujet ; null = aucun ne connaît la commande. */
export const translateExtra: Translate = (t) => {
  for (const f of [translateFrontier, translateContestHall, translateFashion, translateBerries, translateVoyages, translateJohto, translateSeals, translatePoffins, translateExtras, translateSound, translateItems, translateScenes, translateStory, translateField, translateHgss, translateLegends]) {
    const r = f(t)
    if (r !== null) return r
  }
  return null
}
