// Drapeaux « du jour » d'Unys (0xAA0 à 0xB03 dans la numérotation du jeu) : effacés quand le jour change.
// Gueriaigle et Moyade s'en servent : fui ou mis K.O., chacun revient à son prochain jour de la semaine.
import { todayNumber } from './dailyFlags'
import type { ScriptState } from './scriptVm'
import { unysFlag } from './unysFlags'

const [FIRST, LAST] = [0xaa0, 0xb03]
const DAY = 0x7e08 // variable à nous : dernier jour vu
const DAYS = 0x7e09 // variable à nous : nombre de changements de jour vus
export const UNYS_HIDDEN_SEEN = 0x7c00 // + rang d'un objet caché qui revient : valeur de DAYS au dernier examen
const STAYS = 0.8 // à chaque nouveau jour, un objet pris qui peut revenir reste pris 4 fois sur 5

/** À chaque changement de carte. Une horloge reculée n'efface rien. */
export function unysDaily(state: ScriptState, today = todayNumber()): void {
  const seen = state.vars[DAY] ?? 0
  if (seen >= today) return
  const low = unysFlag(FIRST)
  state.flags = state.flags.filter((f) => f < low || f > low + LAST - FIRST)
  state.vars[DAY] = today
  state.vars[DAYS] = (state.vars[DAYS] ?? 0) + 1
}

/** Objet caché encore pris ? Celui qui revient (`rank`) a sa chance pour chaque jour passé depuis le dernier examen. */
export function unysTaken(flags: Set<number>, vars: Record<number, number>, flag: number, rank?: number, random = Math.random()): boolean {
  if (rank === undefined) return flags.has(flag)
  const [mark, days] = [UNYS_HIDDEN_SEEN + rank, vars[DAYS] ?? 0]
  const passed = days - (vars[mark] ?? 0)
  vars[mark] = days
  if (!flags.has(flag)) return false
  if (passed <= 0 || random < STAYS ** passed) return true
  flags.delete(flag)
  return false
}
