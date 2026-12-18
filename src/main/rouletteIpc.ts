// Roulette (Émeraude) : données et images du cache, équipe du joueur, jetons (rendus par l'écran via setSlotCoins).
import { ipcMain } from 'electron'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { IPC } from '@shared/api'
import type { RouletteMeta, RoulettePayload } from '@shared/rouletteTypes'
import type { SlotMachineMeta } from '@shared/slotMachine'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave } from './saveStore'

const json = async <T>(path: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(path, 'utf-8')) as T
  } catch {
    return null
  }
}

export function registerRouletteIpc(): void {
  ipcMain.handle(IPC.rouletteGet, async (): Promise<RoulettePayload | null> => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    const meta = await json<RouletteMeta>(join(dir, 'roulette.json'))
    if (!meta) return null
    let sprites: string
    try {
      sprites = `data:image/png;base64,${(await readFile(join(dir, 'roulette-sprites.png'))).toString('base64')}`
    } catch {
      return null
    }
    const slot = await json<SlotMachineMeta>(join(dir, 'slot-machine.json'))
    const save = await loadSave()
    const has = (id: string): boolean => save.party.some((m) => m.species === id)
    return {
      meta, sprites, coins: save.coins ?? 0, hasShroomish: has('shroomish'), hasTaillow: has('taillow'),
      se: slot ? { bet: slot.se.bet, pin: slot.se.pin, jackpot: slot.se.jackpot, win: slot.se.win } : null
    }
  })
}
