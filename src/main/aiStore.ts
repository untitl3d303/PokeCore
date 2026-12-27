import { readFile } from 'fs/promises'
import { join } from 'path'
import type { AiData } from '@shared/battleAiData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { withShowdownData } from './aiShowdown'
import { isSinnoh, isUnys } from './sinnohPlay'
import { SINNOH_AI } from './sinnohAi'

let loaded: { sha1: string; data: AiData } | null = null

// Scripts d'IA lus dans la ROM ; attaques et types remplacés par ceux de Showdown (ai.json du cache, voir gbaAi.ts) ; null = cache ancien (IA de secours).
export async function loadAi(): Promise<AiData | null> {
  if (isSinnoh() || isUnys()) return SINNOH_AI // jamais les scripts d'une ROM GBA à Sinnoh
  const rom = await activeRom()
  if (!rom) return null
  if (loaded && loaded.sha1 === rom.sha1) return loaded.data
  try {
    const data = withShowdownData(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'ai.json'), 'utf-8')) as AiData)
    loaded = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}
