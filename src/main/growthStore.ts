import { readFile } from 'fs/promises'
import { join } from 'path'
import type { GrowthData } from '@shared/growth'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'

let loaded: { sha1: string; data: GrowthData } | null = null

// Taux de capture, XP donnée et courbe de croissance (lus dans la ROM, voir gbaBaseStats.ts).
export async function loadGrowth(): Promise<GrowthData | null> {
  const rom = (await listRoms()).kanto
  if (!rom) return null
  if (loaded && loaded.sha1 === rom.sha1) return loaded.data
  try {
    const data = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'growth.json'), 'utf-8')) as GrowthData
    loaded = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}
