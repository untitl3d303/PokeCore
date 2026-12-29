// Pack « Cadres et dialogues » : les images et la police d'un autre jeu, lues dans SA ROM (le jeu joué ne change pas).
import type { BattleUi } from '@shared/battleUi'
import { IPC } from '@shared/api'
import type { DsUi } from '@shared/dsUi'
import { framePackView, FRAME_GAMES, type FrameGame, type FramePackData, type FramePackView } from '@shared/framePack'
import { ipcMain } from 'electron'
import { battleState, battleStyleView } from './battleStyle'
import { gbaStyleRom, gen4StyleRom } from './battleStyleAssets'
import { readGbaUi } from './gbaUiFiles'
import { dsUi } from './nds/gen4/gen4Ui'
import { gen5Ui } from './nds/gen5/gen5Ui'
import { dsRom } from './nds/dsStore'
import { listRoms } from './romStore'

async function gbaPack(style: 'kanto' | 'hoenn'): Promise<BattleUi | null> {
  const rom = await gbaStyleRom(style)
  const info = (await listRoms())[style]
  return rom && info ? readGbaUi(rom.dir, info.game) : null
}

async function dsPack(style: 'sinnoh' | 'johto' | 'unys'): Promise<DsUi | null> {
  if (style === 'unys') {
    const rom = await dsRom()
    return rom ? gen5Ui(rom) : null
  }
  const rom = await gen4StyleRom(style)
  return rom ? dsUi(rom) : null
}

/** null : pas de ROM pour ce jeu, ou illisible ; l'écran garde alors les cadres du jeu joué. */
export async function readFramePack(style: unknown): Promise<FramePackData | null> {
  const s = style as FrameGame
  if (!FRAME_GAMES.includes(s)) return null
  try {
    if (s === 'kanto' || s === 'hoenn') {
      const ui = await gbaPack(s)
      return ui ? { ui } : null
    }
    const ds = await dsPack(s)
    return ds ? { ds } : null
  } catch (e) {
    console.error(`cadres ${s} :`, e)
    return null
  }
}

export async function readFramePackView(): Promise<FramePackView> {
  return framePackView(await battleStyleView(), (await battleState()).has)
}

export function registerFramePackIpc(): void {
  ipcMain.handle(IPC.framePackView, () => readFramePackView())
  ipcMain.handle(IPC.framePack, (_e, style: unknown) => readFramePack(style))
}
