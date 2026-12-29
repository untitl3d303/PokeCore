import { readFile } from 'fs/promises'
import { join } from 'path'
import type { BattleTexts } from '@shared/battleTexts'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { anyKey, anyNames } from './nds/dsFallback'
import { withDsAbilities } from './nds/dsMerge'
import { with7Abilities } from './n3ds/gen7Merge'
import { platineBattleTexts } from './source/platine'
import { unysBattleTexts } from './unysSource'

let loaded: { key: string; data: BattleTexts } | null = null

// Phrases de combat de dresseur lues dans la ROM (battle-text.json) ; null = phrases par défaut.
export const loadBattleTexts = async (): Promise<BattleTexts | null> => with7Abilities(await regionTexts())

async function regionTexts(): Promise<BattleTexts | null> {
  const sinnoh = (await platineBattleTexts()) ?? (await unysBattleTexts())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return null
  const key = `${rom.sha1}:${await anyKey()}`
  if (loaded?.key === key) return loaded.data
  try {
    const data = withDsAbilities(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-text.json'), 'utf-8')) as BattleTexts, await anyNames())
    loaded = { key, data }
    return data
  } catch {
    return null
  }
}
