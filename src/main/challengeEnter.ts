// Arrivée sur une carte (Émeraude) : défis abandonnés si le joueur n'est plus dans leur bâtiment (shared/challengeGuard), et chronomètre de
// la Butte remis à l'état de la sauvegarde en cours (une autre sauvegarde a pu être jouée avant).
import { dropHillChallenge, dropTentChallenge } from '@shared/challengeGuard'
import { loadSave, writeSave } from './saveStore'
import { loadHill, setHillLive } from './trainerHill'

export async function challengeEnter(here: { group: number; index: number }): Promise<void> {
  const save = await loadSave()
  let changed = dropTentChallenge(save.tent, here)
  if (save.hill && (save.hill.active || save.hill.since !== null)) {
    const maps = (await loadHill())?.maps
    if (maps && dropHillChallenge(save.hill, maps, here)) changed = true
  }
  if (changed) await writeSave(save)
  setHillLive(save.hill)
}
