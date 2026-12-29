import { readFile } from 'fs/promises'
import { join } from 'path'
import type { GrowthData } from '@shared/growth'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { anyKey, anySpecies } from './nds/dsFallback'
import { withDsGrowth } from './nds/dsMerge'
import { with7Growth } from './n3ds/gen7Merge'
import { platineGrowth } from './source/platine'
import { unysGrowth } from './unysSource'

let loaded: { key: string; data: GrowthData } | null = null

// Taux de capture, XP donnée et courbe de croissance (lus dans la ROM, voir gbaBaseStats.ts).
export const loadGrowth = async (): Promise<GrowthData | null> => with7Growth(await regionGrowth())

async function regionGrowth(): Promise<GrowthData | null> {
  const sinnoh = (await platineGrowth()) ?? (await unysGrowth())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${await anyKey()}`
  if (loaded?.key === key) return loaded.data
  try {
    const data = withDsGrowth(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'growth.json'), 'utf-8')) as GrowthData, await anySpecies())
    loaded = { key, data }
    return data
  } catch {
    return null
  }
}
