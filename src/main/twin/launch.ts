// Mode 2J scindé, demandes du lanceur et des deux pages : ouvrir deux parties, savoir laquelle est la sienne, quitter, invités.
import { ipcMain, session, shell } from 'electron'
import { IPC } from '@shared/api'
import { tr } from '@shared/lang/tr'
import { cleanOpen, type GuestInput, type TwinBoot, type TwinOpen, type TwinSettings } from '@shared/twin'
import { loadGameNames } from '../frNames'
import { listSlots, selectSlot } from '../saveStore'
import { createGuest, deleteGuest, listGuests, updateGuest } from './guests'
import { changeTwin, leaveTwin, openTwin, setTyping, swapTwin, tellOther, twinStateFor } from './layout'
import { guestSavesDir, validGuest, type Player } from './playerDir'
import { loadTwinSettings } from './twinSettings'

let opened: TwinOpen | null = null
let prefs: TwinOpen['prefs'] | null = null
let opening = false

// Rend le message à montrer si ça n'a pas marché : le lanceur est alors toujours là.
async function open(raw: unknown): Promise<string | null> {
  const o = cleanOpen(raw)
  if (!o || (o.guest && !listGuests().some((g) => g.id === o.guest))) return tr('Ce choix n’est pas possible.', 'This choice is not possible.')
  if (opening) return null
  opening = true
  try {
    // réservée avant que le moteur 2 démarre : sans choix, il prendrait la plus récente, peut-être celle-ci
    const first = o.starts[0].slot
    if (first && (await selectSlot(first)).slotId !== first) return tr('La sauvegarde de la partie 1 est introuvable.', 'The save for game 1 is missing.')
    opened = o
    prefs = o.prefs
    const player: Player = o.guest ? { kind: 'guest', id: o.guest, lend: o.lend } : { kind: 'solo' }
    await openTwin({ mode: o.mode, link: o.link, player, inputs: o.inputs })
    return null
  } catch (e) {
    console.error('[partie 2] pas ouverte', e)
    return e instanceof Error ? e.message : String(e)
  } finally {
    opening = false
  }
}

function boot(senderId: number): TwinBoot | null {
  const s = twinStateFor(senderId)
  if (!s || !opened) return null
  const mine = s.part === 1 ? prefs : null
  if (mine) prefs = null
  return { part: s.part, mode: s.mode, link: s.link, start: opened.starts[s.part], prefs: mine }
}

const inputOf = (raw: unknown): GuestInput => (typeof raw === 'object' && raw ? (raw as GuestInput) : {})

async function removeGuest(id: unknown): Promise<boolean> {
  if (!validGuest(id) || !(await deleteGuest(id, (path) => shell.trashItem(path)))) return false
  await session.fromPartition(`persist:invite-${id}`).clearStorageData() // ses réglages (touches, affichage)
  return true
}

export function registerTwinIpc(): void {
  ipcMain.handle(IPC.twinGet, (e) => twinStateFor(e.sender.id))
  ipcMain.handle(IPC.twinSettings, (_e, change: unknown) => (typeof change === 'object' && change ? changeTwin(change as Partial<TwinSettings>) : loadTwinSettings()))
  ipcMain.on(IPC.twinTyping, (e, on: unknown) => setTyping(e.sender.id, on === true))
  ipcMain.on(IPC.twinNet, (e, data: unknown) => tellOther(e.sender.id, data))
  ipcMain.on(IPC.twinSwap, (e) => swapTwin(e.sender.id))
  ipcMain.handle(IPC.twinOpen, (_e, o: unknown) => open(o))
  ipcMain.handle(IPC.twinBoot, (e) => boot(e.sender.id))
  ipcMain.handle(IPC.twinLeave, (e) => leaveTwin(e.sender.id))
  ipcMain.handle(IPC.guestList, () => listGuests())
  ipcMain.handle(IPC.guestSave, (_e, id: unknown, g: unknown) => (id === null ? createGuest(inputOf(g)) : validGuest(id) ? updateGuest(id, inputOf(g)) : null))
  ipcMain.handle(IPC.guestDelete, (_e, id: unknown) => removeGuest(id))
  ipcMain.handle(IPC.guestSlots, async (_e, id: unknown) => (validGuest(id) ? listSlots(await loadGameNames(), guestSavesDir(id)) : []))
}
