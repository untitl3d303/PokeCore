import { readFile } from 'fs/promises'
import { join } from 'path'
import type { BattleTexts } from '@shared/battleTexts'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'

let loaded: { sha1: string; data: BattleTexts } | null = null

// Phrases de combat de dresseur lues dans la ROM (battle-text.json) ; null = phrases par défaut.
export async function loadBattleTexts(): Promise<BattleTexts | null> {
  const rom = (await listRoms()).kanto
  if (!rom) return null
  if (loaded && loaded.sha1 === rom.sha1) return loaded.data
  try {
    const data = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-text.json'), 'utf-8')) as BattleTexts
    loaded = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}
