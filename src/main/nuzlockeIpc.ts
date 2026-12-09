import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import { commitSave, loadSave, writeSave } from './saveStore'
import { nzStatus, takeNotice } from './nuzlocke'

// Canaux du Nuzlocke / Mode K.O. (messages de fin de combat, état, surnom après une capture).
export function registerNuzlockeIpc(): void {
  ipcMain.handle(IPC.nzNotice, async () => {
    const n = takeNotice()
    // partie perdue : écrite tout de suite sur le disque (recharger l'ancienne sauvegarde ne la sauve pas)
    if (n.gameOver) await commitSave(null)
    return n
  })
  ipcMain.handle(IPC.nzStatus, async () => nzStatus(await loadSave()))
  ipcMain.handle(IPC.nzNick, async (_e, uid: string, nickname: string) => {
    if (typeof uid !== 'string' || typeof nickname !== 'string') return
    const save = await loadSave()
    const mon = save.party.find((m) => m.uid === uid) ?? save.pc.boxes.flat().find((m) => m?.uid === uid)
    if (!mon) return
    mon.nickname = nickname.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 10) || undefined
    await writeSave(save)
  })
}
