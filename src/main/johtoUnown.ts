// Ruines d'Alpha : tirage de la forme rencontrée et réponses aux scripts du centre de recherche.
import { allLetters, knownUnown, rollUnown, UNOWN_MARK_ZONE } from '@shared/johtoUnown'
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag } from '@shared/sinnohFlags'
import { radioPlaying } from './johtoRadio'
import { loadSave } from './saveStore'

const PUZZLE_FLAG = 0x977 // quatre drapeaux à la file

/** Lettre rencontrée ; null tant qu'aucun puzzle n'est résolu. */
export async function johtoUnownWild(group: number, index: number): Promise<number | null> {
  const save = await loadSave()
  const solved = [0, 1, 2, 3].map((i) => save.story.flags.includes(sinnohFlag(PUZZLE_FLAG + i)))
  // l'air des ruines à la radio favorise les formes pas encore connues
  return rollUnown(solved, knownUnown(save), { marks: sinnohZone(group, index) === UNOWN_MARK_ZONE, radio: radioPlaying() === 'unown' })
}

/** `what` : 0 = nombre de formes connues, 1 = les 26 lettres sont-elles là ? */
export function johtoUnownCount(save: SaveData, what: number): number {
  const known = knownUnown(save)
  return what ? (allLetters(known) ? 1 : 0) : known.length
}
