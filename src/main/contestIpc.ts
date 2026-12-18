// Concours (Émeraude) : données de la ROM (cache contest.json) + le monstre choisi dans l'équipe. Règles : shared/contest.ts, écran : renderer/game/ContestScreen.
import { BrowserWindow, ipcMain } from 'electron'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { IPC } from '@shared/api'
import type { PlayerEntry } from '@shared/contest'
import type { ContestPayload } from '@shared/contestGfxTypes'
import { ROM_MOVE_COUNT } from '@shared/contestTypes'
import { conditionsOf } from '@shared/pokeblock'
import type { StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave } from './saveStore'

// Le monstre d'équipe devient un concurrent : numéro national, surnom, 4 attaques (numéros de la ROM, 0 = vide), conditions des blocs
export function playerEntry(mon: StoredMon, trainer: string, nickname: string): { entry: PlayerEntry; extra: Record<number, string> } {
  const cond = conditionsOf(mon)
  const extra: Record<number, string> = {}
  const moves = [0, 1, 2, 3].map((i) => {
    const id = mon.moves[i]
    if (!id) return 0
    const m = gameDex.moves.get(id)
    if (m.num >= ROM_MOVE_COUNT) extra[m.num] = m.name
    return m.num
  })
  return { entry: { species: gameDex.species.get(mon.species).num, nickname, trainer, moves, cool: cond.cool, beauty: cond.beauty, cute: cond.cute, smart: cond.smart, tough: cond.tough, sheen: cond.sheen }, extra }
}

export function registerContestIpc(): void {
  ipcMain.handle(IPC.contestGet, async (_e, slot: number): Promise<ContestPayload | null> => {
    const rom = await activeRom()
    if (!rom) return null
    let file: { data: ContestPayload['data']; gfx: ContestPayload['gfx']; moveNames: string[] }
    try {
      file = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'contest.json'), 'utf-8'))
    } catch {
      return null
    }
    const save = await loadSave()
    const mon = save.party[slot]
    if (!mon || mon.egg !== undefined) return null
    const names = await loadGameNames()
    const nickname = (mon.nickname || speciesName(names, mon.species) || mon.species).toUpperCase().slice(0, 10)
    const { entry, extra } = playerEntry(mon, save.trainerName, nickname)
    return { ...file, extraNames: extra, player: entry, shiny: mon.shiny }
  })
  // Menu développeur : demande à la fenêtre du jeu d'ouvrir un concours d'essai
  ipcMain.on(IPC.contestDev, (_e, req: { category: number; rank: number }) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.contestDev, req)
  })
}
