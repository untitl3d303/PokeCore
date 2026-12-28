// Parties de Sinnoh bloquées par un ancien défaut du lanceur, remises comme la console les aurait laissées.
import type { ScriptState } from './scriptVm'
import { SINNOH_BADGE, sinnohFlag, sinnohVar } from './sinnohFlags'

// Bâtiment Galaxie de Vestigion : la scène s'arrêtait juste après la victoire sur Jupiter (sens du joueur jamais donné aux
// scripts). Elle est partie, mais ni le marchand de vélos ni Cynthia ne suivaient. On pose la fin de cette scène.
const GONE = sinnohFlag(509) // Jupiter et ses sbires partis : posé par cette scène seulement
const DONE = sinnohFlag(129)
const SET = [443, 450, 511, 2439].map(sinnohFlag)
const CLEARED = [402, 512, 510].map(sinnohFlag)
const CITY = sinnohVar(16506)

export function freeEterna(story: Pick<ScriptState, 'flags' | 'vars'>): boolean {
  if (!story.flags.includes(GONE) || story.flags.includes(DONE)) return false
  story.flags = [...new Set([...story.flags.filter((f) => !CLEARED.includes(f)), DONE, ...SET])]
  story.vars[CITY] = 3
  return true
}

// Arène d'Unionpolis : les deux plots à côté de Kiméra restaient là après la victoire (script de retour de combat jamais rejoué).
const RELIC = SINNOH_BADGE + 4
const POSTS = sinnohFlag(0x29c)
const ENGAGED = sinnohFlag(142) // levé par les scripts le temps d'un combat ; restait levé après une défaite

export function freeHearthome(story: Pick<ScriptState, 'flags'>): boolean {
  if (story.flags.includes(ENGAGED)) story.flags = story.flags.filter((f) => f !== ENGAGED)
  if (!story.flags.includes(RELIC) || story.flags.includes(POSTS)) return false
  story.flags = [...story.flags, POSTS]
  return true
}
