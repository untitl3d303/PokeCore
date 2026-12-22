// Icônes et descriptions Platine pour les écrans d'équipe et de Sac en combat.
import { itemToDs } from '../shared/sinnohItems'
import { platinumRom } from './sinnohData'
import { dsMonIcon, dsPng } from './nds/dsSprites'
import { itemIcon } from './nds/gen4/gen4Icons'
import { readGen4Items } from './nds/gen4/gen4Items'

export async function dsBagItem(num: number): Promise<{ icon: string | null; desc: string } | null> {
  const rom = await platinumRom()
  const n = Number.isInteger(num) ? itemToDs(num) : 0
  if (!rom || !n) return null
  const img = itemIcon(rom, n)
  return { icon: img ? dsPng(img) : null, desc: readGen4Items(rom).descs[n] ?? '' }
}

export async function dsPartyIcon(dex: number): Promise<string | null> {
  const rom = await platinumRom()
  return rom && Number.isInteger(dex) && dex >= 1 && dex <= 493 ? dsMonIcon(rom, dex) : null
}
