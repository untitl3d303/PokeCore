// La scène des concours n'a aucune porte : tant qu'un concours est en cours, une partie enregistrée là
// reprend devant le comptoir. Module sans dépendance (la sauvegarde l'appelle).
import type { SaveData, SaveLocation } from '@shared/mon'
import { CONTEST_ONGOING_VAR, CONTEST_STAGE_HIDDEN } from '@shared/sinnohContestGame'
import type { ContestPlaces } from './nds/gen4/gen4ContestPlace'

let places: ContestPlaces | null = null
export const guardContest = (p: ContestPlaces | null): void => void (places = p)

/** `story` : celle qui va être écrite ; remise comme après un concours si on était sur la scène. */
export function contestSafeLocation(at: SaveLocation, story?: SaveData['story']): SaveLocation {
  if (!places || at.group !== places.stage.group || at.index !== places.stage.index) return at
  if (story) {
    story.vars[CONTEST_ONGOING_VAR] = 0
    for (const flag of CONTEST_STAGE_HIDDEN) if (!story.flags.includes(flag)) story.flags.push(flag)
  }
  return { ...at, ...places.lobby }
}
