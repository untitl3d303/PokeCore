// Capture guidée de Timmy : équipe prêtée à Timmy et monstre sauvage, depuis le cache de la ROM (wally-battle.json).
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { StoredMon } from '@shared/mon'
import type { WallyBattle } from '@shared/wallyBattle'
import { createMon } from './dex'
import { gameDex } from './gameData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { isSinnoh } from './sinnohPlay'
import { loadSinnohDemo, type WallyTexts } from './sinnohPartner'
import { speciesId } from './trainerBattle'

export async function loadWallyBattle(): Promise<{ ally: StoredMon; foe: { species: string; level: number }; attackTurns?: number; texts?: WallyTexts; oldMan?: boolean } | null> {
  if (isSinnoh()) return loadSinnohDemo()
  const rom = await activeRom()
  if (!rom) return null
  try {
    const wb = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'wally-battle.json'), 'utf-8')) as WallyBattle
    const allyId = speciesId(wb.ally.species)
    const foeId = speciesId(wb.foe.species)
    const moves = wb.ally.moves.map((n) => gameDex.moves.all().find((m) => m.num === n)?.id as string | undefined).filter((m): m is string => !!m)
    if (!allyId || !foeId || moves.length === 0) return null
    const ally = createMon(allyId, wb.ally.level, { moves })
    return ally ? { ally, foe: { species: foeId, level: wb.foe.level }, ...(wb.oldMan ? { oldMan: true, attackTurns: 0 } : {}) } : null
  } catch {
    return null
  }
}
