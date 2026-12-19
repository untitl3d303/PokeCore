// Concours (Émeraude) : données de la ROM (cache contest.json) + le monstre choisi dans l'équipe. Règles : shared/contest.ts, écran : renderer/game/ContestScreen.
// Le script du Hall passe par le même état (contestSpecials : adversaires tirés à l'inscription, places à la fin).
import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/api'
import type { ContestPayload } from '@shared/contestGfxTypes'
import type { ContestOutcome } from '@shared/contestShow'
import { sysIds } from '@shared/gameProfile'
import { beginResults, contestSpecial, currentSession, hallPayload, loadContestFile, nicknameOf, paintingInfo, scarfOf, setOutcome, type ContestVars } from './contestSpecials'
import { playerEntry } from './contestEntry'
import { loadSave } from './saveStore'

export { playerEntry }

export function registerContestIpc(): void {
  ipcMain.handle(IPC.contestGet, async (_e, slot: number, fromScript?: boolean): Promise<ContestPayload | null> => {
    const file = await loadContestFile()
    if (!file) return null
    const save = await loadSave()
    const mon = save.party[slot]
    if (!mon || mon.egg !== undefined) return null
    const { entry, extra } = playerEntry(mon, save.trainerName, await nicknameOf(mon), await scarfOf(mon))
    const s = fromScript ? currentSession() : null
    const flags = new Set(save.story.flags)
    return { ...file, extraNames: extra, player: entry, shiny: mon.shiny, opponents: s?.opponents, gameCleared: sysIds('emerald').gameClear.some((f) => flags.has(f)) }
  })
  // Menu développeur : demande à la fenêtre du jeu d'ouvrir un concours d'essai
  ipcMain.on(IPC.contestDev, (_e, req: { category: number; rank: number }) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.contestDev, req)
  })
  // Script du Hall : specials de l'accueil / de la salle, session du concours, places rendues par l'écran
  ipcMain.handle(IPC.contestSpecial, (_e, id: number, v: ContestVars) => (Number.isInteger(id) && v ? contestSpecial(id, v) : null))
  ipcMain.handle(IPC.contestSession, () => currentSession())
  ipcMain.handle(IPC.contestOutcome, (_e, o: ContestOutcome | null) => setOutcome(o))
  ipcMain.handle(IPC.contestResults, () => beginResults())
  ipcMain.handle(IPC.contestHall, () => hallPayload())
  ipcMain.handle(IPC.contestPainting, (_e, n: number) => (Number.isInteger(n) && n >= 0 && n <= 13 ? paintingInfo(n) : null))
}
