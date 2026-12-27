// Dex régional de la ROM active (cache regionalDex.json, écrit par mapCache) : numéros nationaux dans l'ordre du dex
// régional. Émeraude = dex de Hoenn (202, ordre lu dans la ROM : gbaDexOrder.findHoennDex) ; Rouge Feu / Vert Feuille = Kanto 1-151.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { platineRegionalDex } from './source/platine'
import { unysRegionalDex } from './unysSource'

export const KANTO_DEX = Array.from({ length: 151 }, (_, i) => i + 1)

export async function loadRegionalDex(): Promise<number[]> {
  const sinnoh = (await platineRegionalDex()) ?? (await unysRegionalDex())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return KANTO_DEX
  try {
    const list = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'regionalDex.json'), 'utf-8')) as unknown
    return Array.isArray(list) && list.length > 0 ? (list as number[]) : KANTO_DEX
  } catch {
    return KANTO_DEX
  }
}
