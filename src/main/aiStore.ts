import { readFile } from 'fs/promises'
import { join } from 'path'
import type { AiData } from '@shared/battleAiData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { withShowdownData } from './aiShowdown'
import { isSinnoh, isUnys } from './sinnohPlay'
import { rulesGen } from './gameData'
import { SINNOH_AI } from './sinnohAi'

let loaded: { key: string; data: AiData } | null = null

// Scripts d'IA lus dans la ROM ; attaques et types remplacés par ceux de Showdown (ai.json du cache, voir gbaAi.ts) ; null = cache ancien (IA de secours).
export async function loadAi(): Promise<AiData | null> {
  if (isSinnoh() || isUnys()) return SINNOH_AI // jamais les scripts d'une ROM GBA à Sinnoh
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${rulesGen()}` // types, puissances et PP suivent les règles de combat
  if (loaded?.key === key) return loaded.data
  try {
    const data = withShowdownData(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'ai.json'), 'utf-8')) as AiData)
    loaded = { key, data }
    return data
  } catch {
    return null
  }
}
