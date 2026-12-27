// Données de l'écran de carte de Sinnoh : images de la ROM, villes visitées, place du joueur et de ses amis.
import type { SinnohTownData } from '@shared/sinnohTownMap'
import { platinumRom } from './sinnohData'
import { platinumTownMap } from './platinumTownMap'
import { isJohto } from './sinnohPlay'
import { johtoTownMap } from './johtoTownMap'

export interface TownMapWho {
  id: string
  group: number
  index: number
  x: number
  y: number
}

/** null sans ROM Platine lisible ou sans image : l'appelant garde alors la liste des villes. */
export async function sinnohTownMap(who: TownMapWho[]): Promise<SinnohTownData | null> {
  const rom = await platinumRom()
  if (!rom) return null
  try {
    if (isJohto()) return await johtoTownMap(rom, who) // sa carte a une autre forme
    return await platinumTownMap(rom, who)
  } catch (e) {
    console.error('Sinnoh, carte de la région illisible :', e)
    return null
  }
}
