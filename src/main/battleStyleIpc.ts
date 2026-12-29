// Réglage « Combats » et son de Platine ou HeartGold pour leur style joué ailleurs.
import { isGen4Style, type BattleStyle } from '@shared/battleStyle'
import type { PlatinePcm } from '@shared/gen4Songs'
import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import { battleStyleView, screenBattleStyle } from './battleStyle'
import { gen4StylePath, gen4StyleRom } from './battleStyleAssets'
import { setBattleSetting } from './nds/dsStore'
import { createPlatineSound } from './platineSound'

const sounds = new Map<BattleStyle, ReturnType<typeof createPlatineSound>>()

async function styleSound(style: unknown, id: unknown): Promise<PlatinePcm | null> {
  const s = style as BattleStyle
  if (!isGen4Style(s) || typeof id !== 'number') return null
  let sound = sounds.get(s)
  if (!sound) {
    sound = createPlatineSound({ active: () => true, rom: () => gen4StyleRom(s), flags: async () => [], hour: () => new Date().getHours(), path: () => gen4StylePath(s) })
    sounds.set(s, sound)
  }
  const r = await sound.handle({ op: 'sound', id })
  return r && typeof r === 'object' ? (r as PlatinePcm) : null
}

export function registerBattleStyleIpc(): void {
  ipcMain.handle(IPC.battleStyleView, () => battleStyleView())
  ipcMain.handle(IPC.battleStyleSet, async (_e, v: unknown) => {
    await setBattleSetting(v)
    return battleStyleView()
  })
  ipcMain.handle(IPC.battleStyleScreen, async (_e, pvp: unknown) => (await screenBattleStyle(pvp === true)) ?? null)
  ipcMain.handle(IPC.battleStyleSound, (_e, style: unknown, id: unknown) => styleSound(style, id))
}
