// Habillage DS servi à l'interface : à Sinnoh celui de Platine, à Unys celui de Blanc 2 (police et fenêtres ; sans
// lui, menus habituels). Gardé en mémoire par ROM.
import type { DsUi } from '@shared/dsUi'
import { dsUi } from './nds/gen4/gen4Ui'
import { gen5Ui } from './nds/gen5/gen5Ui'
import { platinumRom } from './sinnohData'
import { isSinnoh, isUnys } from './sinnohPlay'
import { unysRom } from './unysData'

export async function readDsSkin(): Promise<DsUi | null> {
  if (isUnys()) {
    const rom = await unysRom()
    return rom ? gen5Ui(rom) : null
  }
  if (!isSinnoh()) return null
  const rom = await platinumRom()
  return rom ? dsUi(rom) : null
}
