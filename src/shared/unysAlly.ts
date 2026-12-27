// Partenaire d'Unys après une défaite : il ne suit plus (comme dans le jeu), la scène peut se rejouer.
import type { ScriptState } from './scriptVm'
import { UNYS_PAIR, UNYS_PAIRED } from './unysFlags'

export function unysDropPartner(story: ScriptState): void {
  if (!story.flags.includes(UNYS_PAIRED)) return
  story.flags = story.flags.filter((f) => f !== UNYS_PAIRED)
  for (const k of Object.values(UNYS_PAIR)) delete story.vars[k]
}
