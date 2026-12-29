// Situation du combat sauvage à Kanto et Hoenn, pour les {#Ball}s qui en dépendent (fond de la mer, déjà capturé).
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BallContext } from '@shared/balls'
import type { SaveData } from '@shared/mon'
import { gameDex } from './gameData'
import { activeRom } from './romStore'
import { cacheDirFor } from './mapCache'

const MAP_TYPE_UNDERWATER = 5 // octet 0x17 de l'en-tête de carte

async function underwater(group: number, index: number): Promise<boolean> {
  const rom = await activeRom()
  if (!rom) return false
  try {
    const meta = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), `${group}-${index}.json`), 'utf-8')) as { mapType?: number }
    return meta.mapType === MAP_TYPE_UNDERWATER
  } catch {
    return false // carte pas en cache : terre ferme
  }
}

export async function gbaBallContext(save: SaveData, group: number, index: number, water: boolean, species: string): Promise<BallContext> {
  return {
    gen: 3,
    dark: false,
    water,
    underwater: await underwater(group, index),
    caught: save.dex.caught.includes(gameDex.species.get(species).num),
    owned: [...save.dex.caught]
  }
}
