import { translateField } from './field'
import { translateItems } from './items'
import { translateScenes } from './scenes'
import { translateSound } from './sound'
import { translateStory } from './story'
import type { Translate } from './types'

/** Essaie chaque sujet ; null = aucun ne connaît la commande. */
export const translateExtra: Translate = (t) => {
  for (const f of [translateSound, translateItems, translateScenes, translateStory, translateField]) {
    const r = f(t)
    if (r !== null) return r
  }
  return null
}
