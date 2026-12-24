// Demandes des scripts de Sinnoh liées aux déplacements (Grotte Retour, chemin du Paradis Fleuri).
import { platinumRom } from './sinnohData'
import { loadSave, writeSave } from './saveStore'
import { turnbackRoll, turnbackZones } from './nds/gen4/sinnohCave'

export async function sinnohVoyageService(op: string, a: number[]): Promise<number | undefined> {
  if (op === 'sinnohseabreak') { // stèle gravée : le chemin reste ouvert
    const save = await loadSave()
    save.sinnohSeabreak = true
    await writeSave(save)
    return 1
  }
  if (op !== 'sinnohturnback' && op !== 'sinnohturnbackhall') return undefined
  const rom = await platinumRom()
  if (!rom) return 0
  return op === 'sinnohturnbackhall' ? turnbackZones(rom)?.hall ?? 0 : turnbackRoll(rom, a[0], a[1])
}
