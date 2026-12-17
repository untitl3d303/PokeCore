import { readFile } from 'fs/promises'
import { join } from 'path'
import type { BattleTexts } from '@shared/battleTexts'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { dsKey, dsNames } from './nds/dsStore'
import { withDsAbilities } from './nds/dsMerge'

let loaded: { key: string; data: BattleTexts } | null = null

// Phrases de combat de dresseur lues dans la ROM (battle-text.json) ; null = phrases par défaut.
export async function loadBattleTexts(): Promise<BattleTexts | null> {
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${await dsKey()}`
  if (loaded?.key === key) return loaded.data
  try {
    const data = withDsAbilities(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-text.json'), 'utf-8')) as BattleTexts, await dsNames())
    loaded = { key, data }
    return data
  } catch {
    return null
  }
}
