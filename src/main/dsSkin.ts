// Habillage DS servi à l'interface : seulement pour une partie à Sinnoh avec la ROM Platine (gardé en mémoire par ROM).
import type { DsUi } from '@shared/dsUi'
import { dsUi } from './nds/gen4/gen4Ui'
import { platinumRom } from './sinnohData'
import { isSinnoh } from './sinnohPlay'

export async function readDsSkin(): Promise<DsUi | null> {
  if (!isSinnoh()) return null
  const rom = await platinumRom()
  return rom ? dsUi(rom) : null
}
