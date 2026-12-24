// Entrée unique des épreuves de concours de Platine : ouvre le concours côté jeu, joue l'épreuve, le referme.
// Rien n’est donné ni retiré ici ; le hall les appelle par sinnohContestPlay.
// Les trois épreuves d'un même concours : passer `keep` aux premières, pour garder adversaires et juges.
import type { ShowSetup } from '@shared/sinnohContestShow'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { actingScreen } from './sinnohContestActingScreen'
import { danceScreen } from './sinnohContestDanceScreen'
import { visualScreen } from './sinnohContestVisualScreen'
import { dsFont } from './sinnohSealsScreen'

type Here = { group: number; index: number } | null | undefined
export interface ContestPlay { keep?: boolean } // le concours reste ouvert côté jeu pour l'épreuve suivante

async function play<T>(scene: MapScene, run: () => Promise<T | null>, music: boolean, here: Here, { keep }: ContestPlay): Promise<T | null> {
  let result: T | null = null
  try {
    result = await run()
    return result
  } catch (e) {
    console.error('[concours]', e)
    return null
  } finally {
    if (!keep || result === null) await window.api.sinnohContest({ kind: 'close' }).catch(() => null)
    if (here && music && scene) void audio.restoreMapMusic(here.group, here.index)
  }
}

/** Épreuve des capacités : notes des quatre participants (joueur en premier) ; null si abandonnée ou impossible. */
export async function playContestActing(scene: MapScene, setup: ShowSetup, here?: Here, opts: ContestPlay = {}): Promise<number[] | null> {
  const open = await window.api.sinnohContest({ kind: 'open', setup }).catch(() => null)
  if (!open) return null
  return play(scene, async () => actingScreen(scene, open, await dsFont()), open.art.sounds.music >= 0, here, opts)
}

/** Épreuve de danse : mêmes notes, mêmes règles d'abandon. */
export async function playContestDance(scene: MapScene, setup: ShowSetup, here?: Here, opts: ContestPlay = {}): Promise<number[] | null> {
  const open = await window.api.sinnohContest({ kind: 'danceOpen', setup }).catch(() => null)
  if (!open) return null
  return play(scene, async () => danceScreen(scene, open, await dsFont()), true, here, opts)
}

/** Épreuve visuelle (habillage) : mêmes notes, mêmes règles d'abandon. */
export async function playContestVisual(scene: MapScene, setup: ShowSetup, here?: Here, opts: ContestPlay = {}): Promise<number[] | null> {
  const open = await window.api.sinnohContest({ kind: 'visualOpen', setup }).catch(() => null)
  if (!open) return null
  return play(scene, async () => visualScreen(scene, open, await dsFont()), true, here, opts)
}
