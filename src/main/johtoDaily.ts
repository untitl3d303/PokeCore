// Remise à zéro quotidienne de la 4e génération (Platine et HeartGold) : les drapeaux « du jour » du jeu (coiffeur,
// concours, baies offertes, jetons des bornes...) sont effacés quand la date du PC avance.
import { todayNumber } from '@shared/dailyFlags'
import type { SaveData } from '@shared/mon'
import { sinnohFlag } from '@shared/sinnohFlags'
import { SINNOH_HIDDEN } from '@shared/sinnohRun/items'
import { platinumRom } from './sinnohData'
import { writeSave } from './saveStore'

// plage des drapeaux du jour, la même dans les deux jeux : 192 drapeaux à la file
const FIRST = 0xaa0
const COUNT = 192
export const JOHTO_DAY_VAR = 0x7f06 // dernier jour vu

/** Platine : deux objets cachés de chaque liste (Île de Fer, Pré Floraville) reviennent, tirés au sort. */
async function regrown(rnd: () => number): Promise<number[]> {
  const rom = await platinumRom()
  if (!rom) return []
  const { readGen4Items } = await import('./nds/gen4/gen4Items')
  return readGen4Items(rom).dailyHidden.flatMap((list) => [0, 1].map(() => SINNOH_HIDDEN + list[Math.floor(rnd() * list.length)]))
}

/** Parties DS seulement ; rend l'état des scripts à jour. */
export async function johtoNewDay(save: SaveData, today = todayNumber(), rnd: () => number = Math.random): Promise<SaveData['story']> {
  const story = save.story
  if ((save.region !== 'johto' && save.region !== 'sinnoh') || (story.vars[JOHTO_DAY_VAR] ?? 0) >= today) return story
  const from = sinnohFlag(FIRST)
  const back = new Set(save.region === 'sinnoh' ? await regrown(rnd) : [])
  story.flags = story.flags.filter((f) => (f < from || f >= from + COUNT) && !back.has(f))
  story.vars[JOHTO_DAY_VAR] = today
  await writeSave(save)
  return story
}
