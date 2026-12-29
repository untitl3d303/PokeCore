import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import type { MegaAfter } from '@shared/megaApi'
import { afterScript, badgesOf, takeStone } from './megaGift'
import { megaOn } from './megaState'
import { loadSave, writeSave } from './saveStore'

export function registerMegaIpc(): void {
  if (!GEN7_PLAYABLE) {
    for (const c of [IPC.megaBadges, IPC.megaAfter, IPC.megaTake]) ipcMain.handle(c, () => (c === IPC.megaBadges ? -1 : null))
    return
  }
  ipcMain.handle(IPC.megaBadges, async () => badgesOf(await loadSave()))
  ipcMain.handle(IPC.megaAfter, async (_e, req: MegaAfter) => {
    if (!req || !Number.isInteger(req.before)) return null
    const save = await loadSave()
    const talk = req.talk && [req.talk.group, req.talk.index, req.talk.object].every(Number.isInteger) ? req.talk : undefined
    const res = afterScript(save, { before: req.before, talk }, megaOn())
    if (res.changed) await writeSave(save)
    return res.offer
  })
  ipcMain.handle(IPC.megaTake, async (_e, key: unknown) => {
    if (typeof key !== 'string') return null
    const save = await loadSave()
    const before = save.items[key] ?? 0
    const left = takeStone(save, key, megaOn())
    if ((save.items[key] ?? 0) !== before) await writeSave(save)
    return left
  })
}
