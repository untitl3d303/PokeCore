// Retient la dernière capture d'un combat, le temps que l'écran en montre le bilan.
import type { CaptureRecap } from '@shared/captureRecap'
import type { GameNames } from '@shared/names'
import type { SaveData, StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import { hasDex } from './nuzlocke'
import { teamMonView } from './teamView'

let last: { uid: string; newSpecies: boolean } | null = null

/** À appeler avant d'ajouter la capture à la sauvegarde. */
export function noteCapture(save: SaveData, mon: StoredMon): void {
  last = { uid: mon.uid, newSpecies: hasDex(save) && !save.dex.caught.includes(gameDex.species.get(mon.species).num) }
}

export function captureRecap(save: SaveData, names: GameNames | null): CaptureRecap | null {
  const cur = last
  last = null
  if (!cur) return null
  const inParty = save.party.find((m) => m.uid === cur.uid)
  const mon = inParty ?? save.pc.boxes.flat().find((m) => m?.uid === cur.uid)
  const view = mon ? teamMonView(mon, names) : null // relâché aussitôt (Nuzlocke) ou gardé à part : pas de bilan
  return view ? { mon: view, newSpecies: cur.newSpecies, toPc: !inParty } : null
}
