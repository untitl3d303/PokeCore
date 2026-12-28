// Retient la dernière capture d'un combat, le temps que l'écran en montre le bilan.
import type { CaptureRecap } from '@shared/captureRecap'
import type { GameNames } from '@shared/names'
import type { SaveData, StoredMon } from '@shared/mon'
import { teamMonView } from './teamView'

let last: string | null = null

export function noteCapture(mon: StoredMon): void {
  last = mon.uid
}

export function captureRecap(save: SaveData, names: GameNames | null): CaptureRecap | null {
  const uid = last
  last = null
  if (!uid) return null
  const inParty = save.party.find((m) => m.uid === uid)
  const mon = inParty ?? save.pc.boxes.flat().find((m) => m?.uid === uid)
  const view = mon ? teamMonView(mon, names) : null // relâché aussitôt (Nuzlocke) ou gardé à part : pas de bilan
  return view ? { mon: view, toPc: !inParty } : null
}
