// Icône de la ROM GBA du joueur (cache Kanto, à défaut Hoenn : mêmes dessins), quel que soit le jeu en cours : pour la
// créature qui suit quand le réglage « Suivi » demande ces icônes. Les autres écrans gardent getMonIcon.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { formSuffix } from '../shared/unown'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'

const LAST = 386

/** null = pas de ROM GBA, icône absente du cache ou espèce trop récente : l'icône habituelle. */
export async function gbaMonIcon(id: number, form?: number): Promise<string | null> {
  if (!Number.isInteger(id) || id < 1 || id > LAST) return null
  const roms = await listRoms()
  for (const rom of [roms.kanto, roms.hoenn]) {
    if (!rom) continue
    try {
      const png = await readFile(join(cacheDirFor(rom.sha1), `mon-icon-${id}${formSuffix(id, form)}.png`))
      return `data:image/png;base64,${png.toString('base64')}`
    } catch {
      // pas (encore) extraite de cette ROM
    }
  }
  return null
}
