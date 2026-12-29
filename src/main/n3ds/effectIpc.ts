// Effets d'Ultra-Soleil : canal côté processus principal.
import { compact } from './compact'
import { app, ipcMain } from 'electron'
import { join } from 'path'
import { GEN7_PLAYABLE } from '../../shared/gen7Gate'
import { EFFECT7_IPC, type EffectReply } from '../../shared/n3ds/effectIpc'
import { tr } from '../../shared/lang/tr'
import { loadEffect } from './effectLoad'
import { ultraRom } from './ultraStore'

export function registerEffect7Ipc(): void {
  if (!GEN7_PLAYABLE) return
  ipcMain.handle(EFFECT7_IPC.load, (_e, number: number): EffectReply => {
    try {
      const rom = ultraRom()
      if (!rom) return { ok: false, error: tr('ROM Ultra-Soleil ou Ultra-Lune introuvable.', 'Ultra Sun or Ultra Moon ROM not found.') }
      return { ok: true, data: compact(loadEffect(rom, Number(number) | 0, { cacheDir: join(app.getPath('userData'), 'pokecoop-cache') })) }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
}
