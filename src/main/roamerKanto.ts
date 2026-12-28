// Monstre errant de Kanto, côté sauvegarde : le même monstre (personnalité, PV, statut) d'une rencontre à l'autre.
import type { SaveData, StoredMon } from '@shared/mon'
import { loadSave, writeSave } from './saveStore'
import { keepSinnohRoamer, takeSinnohRoamer } from './sinnohRoam'
import { keepJohtoRoamer, takeJohtoRoamer } from './johtoRoam'

let announced = 0 // espèce tirée par la dernière rencontre (0 = aucune)

export function announceRoamer(species: number): void {
  announced = species
}

// Monstre du combat qui commence : null si ce n'est pas l'errant de Kanto. `built` = monstre créé pour ce combat, gardé
// à la 1re rencontre. L'appelant écrit la sauvegarde.
export function takeRoamer(save: SaveData, species: number, built: StoredMon): StoredMon | null {
  const dsOne = takeSinnohRoamer(save, species, built) ?? takeJohtoRoamer(save, species, built) // errante de Sinnoh ou de Johto
  if (dsOne) return dsOne
  const r = save.roamer
  if (!announced || announced !== species || !r?.active || r.group === undefined) return null
  r.mon ??= { ...built }
  return { ...r.mon }
}

// Fin du combat : PV et statut gardés (la capture ou le K.O. retirent l'errant ailleurs, voir postLeague)
export async function keepRoamer(state: { hp: number; status?: string } | null): Promise<void> {
  announced = 0
  const save = await loadSave()
  if (state && (keepSinnohRoamer(save, state) || keepJohtoRoamer(save, state))) return writeSave(save)
  if (!state || !save.roamer?.mon) return
  save.roamer.mon.currentHp = state.hp
  save.roamer.mon.status = state.status
  await writeSave(save)
}
