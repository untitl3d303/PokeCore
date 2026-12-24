// Pas du joueur sur les îles d'événement d'Émeraude : compteur de la roche (Île Aurore) et cache-cache de Mew (Île Lointaine).
import {
  EM_FARAWAY_INTERIOR, emBirthIslandStep, FLAG_CAUGHT_MEW, FLAG_HIDE_MEW, MEW_FOUND, VAR_MEW_STEPS
} from '@shared/emIslands'
import type MapScene from './MapScene'

const MEW = 1 // numéro local de Mew sur sa carte

export function emIslandStep(here: { group: number; index: number }, state: { flags: number[]; vars: Record<number, number> }, scene: MapScene | null): void {
  emBirthIslandStep(here.group, here.index, state.vars)
  if (here.group !== EM_FARAWAY_INTERIOR.group || here.index !== EM_FARAWAY_INTERIOR.map) return
  const steps = state.vars[VAR_MEW_STEPS] ?? 0
  if (steps === MEW_FOUND || state.flags.includes(FLAG_HIDE_MEW) || state.flags.includes(FLAG_CAUGHT_MEW)) return
  state.vars[VAR_MEW_STEPS] = steps >= 9999 ? 0 : steps + 1
  scene?.hideAndSeek(MEW, state.vars[VAR_MEW_STEPS])
}
