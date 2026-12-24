// Un concours inscrit par le hall, du début à la fin : les épreuves de son mode, puis les résultats.
import type MapScene from './MapScene'
import { resultsScreen } from './sinnohContestResultsScreen'
import { playContestActing, playContestDance, playContestVisual } from './sinnohContestShow'
import { dsFont } from './sinnohSealsScreen'

type Here = { group: number; index: number } | null | undefined
const PHASES: Record<number, (typeof playContestVisual)[]> = { 2: [playContestVisual, playContestDance, playContestActing], 3: [playContestVisual], 5: [playContestDance], 7: [playContestActing] }

/** Vrai = joué jusqu'au bout ; faux = abandonné ou impossible. */
export async function playContest(scene: MapScene, here: Here): Promise<boolean> {
  const setup = await window.api.sinnohContest({ kind: 'script', op: 'setup', args: [] })
  const comp = setup?.values?.[0]
  const phases = PHASES[comp ?? -1]
  if (!phases) return false
  // le jeu connaît l'inscription : la demande de la fenêtre ne compte pas
  for (const phase of phases) if (!(await phase(scene, { type: 0, rank: 0 }, here, { keep: true }))) return false
  // entraînement : pas de podium, l'hôtesse dit le résultat
  if (comp === 2) {
    const open = await window.api.sinnohContest({ kind: 'results' })
    if (!open) return false
    await resultsScreen(scene, open, await dsFont(), here)
  }
  return !!(await window.api.sinnohContest({ kind: 'script', op: 'done', args: [] }))?.values?.[0]
}
