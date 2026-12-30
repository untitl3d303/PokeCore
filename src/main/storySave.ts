import { cleanBeaten } from '@shared/trainerRematch'
import { cleanRematch } from '@shared/emRematch'
import { cleanLilycove } from '@shared/lilycove'
import { cleanRotSpots } from '@shared/rotatingTiles'
import { cleanRotGates } from '@shared/rotatingGate'
import { cleanNpcSpots } from '@shared/npcSpots'
import { VAR_TEMP, type ScriptState } from '@shared/scriptVm'
import { loadSave, writeSave } from './saveStore'

// Range l'état de l'histoire reçu du jeu dans la sauvegarde.
export async function saveStory(state: ScriptState): Promise<void> {
  const save = await loadSave()
  // les variables temporaires (0x8000 et plus) ne sont pas sauvegardées
  const vars: Record<number, number> = {}
  for (const [k, v] of Object.entries(state.vars)) if (Number(k) < VAR_TEMP) vars[Number(k)] = v
  const beaten = cleanBeaten(state.beaten)
  const rematch = state.rematch ? cleanRematch(state.rematch) : undefined
  const lilycove = cleanLilycove(state.lilycove)
  const rotSpots = cleanRotSpots(state.rotSpots)
  const rotGates = cleanRotGates(state.rotGates)
  const npcSpots = cleanNpcSpots(state.npcSpots)
  save.story = { flags: state.flags, vars, ...(Object.keys(beaten).length ? { beaten } : {}), ...(rematch ? { rematch } : {}), ...(lilycove ? { lilycove } : {}), ...(rotSpots ? { rotSpots } : {}), ...(rotGates ? { rotGates } : {}), ...(npcSpots ? { npcSpots } : {}), ...(state.savedMusic !== undefined && state.savedMusic > 0 && state.savedMusic < 0xffff ? { savedMusic: state.savedMusic } : {}) }
  await writeSave(save)
}
