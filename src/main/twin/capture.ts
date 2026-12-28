// Aiguillage des demandes des pages, sans toucher aux centaines de réponses déjà écrites : on se place devant ipcMain
// avant qu'elles s'enregistrent.
import type { IpcMain, IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import { IPC } from '@shared/api'

type Handler = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
type Listener = (event: IpcMainEvent, ...args: unknown[]) => void

// Toujours traité par l'application, même demandé par la page de la partie 2 : fenêtres, boîtes de dialogue, ROM communes, mise à jour.
export const HOST_CHANNELS: ReadonlySet<string> = new Set([
  IPC.windowGet, IPC.windowSet, IPC.windowMode, IPC.romImport, IPC.romRemove, IPC.dsRemove, IPC.updateCheck, IPC.updateInstall,
  IPC.relaunch, IPC.perfGet, IPC.perfSet, IPC.langSet, IPC.dsSprites, IPC.openLogs, IPC.devOpen,
  IPC.romFolderGet, IPC.romFolderPick, IPC.romFolderRescan, IPC.romFolderUse, IPC.twinGet, IPC.twinTyping, IPC.twinSettings,
  IPC.twinSwap, IPC.twinOpen, IPC.twinBoot, IPC.twinLeave, IPC.twinNet, IPC.guestList, IPC.guestSave, IPC.guestDelete, IPC.guestSlots
])

// Celles qui changent un réglage ou une ROM communs : seule l'application les écrit, puis le moteur 2 relit.
export const SHARED_CHANGES: ReadonlySet<string> = new Set([
  IPC.romImport, IPC.romRemove, IPC.dsRemove, IPC.dsSprites, IPC.langSet, IPC.romFolderPick, IPC.romFolderRescan, IPC.romFolderUse
])

export interface Route {
  isTwin: (senderId: number) => boolean
  ask: (channel: string, args: unknown[]) => Promise<unknown>
  say: (channel: string, args: unknown[]) => void
  changed: () => Promise<void> // un réglage ou une ROM communs viennent de changer
  own: (senderId: number, channel: string, args: unknown[]) => { value: unknown } | null // réponse propre au mode scindé (fenêtre)
}

// Application : une demande de la page 2 part au moteur 2. Jamais de repli sur la partie 1 : elle écrirait dans la mauvaise sauvegarde.
export function routeIpc(ipc: Pick<IpcMain, 'handle' | 'on'>, r: Route): void {
  const handle = ipc.handle.bind(ipc)
  const on = ipc.on.bind(ipc)
  const away = (e: { sender: { id: number } }, ch: string): boolean => r.isTwin(e.sender.id) && !HOST_CHANNELS.has(ch)
  const here = (ch: string, fn: Handler): Handler =>
    !SHARED_CHANGES.has(ch)
      ? fn
      : async (e, ...args) => {
          try {
            return await fn(e, ...args)
          } finally {
            await r.changed() // avant la réponse : la page 2 relit aussitôt
          }
        }
  ipc.handle = (ch: string, fn: Handler) => {
    const own = here(ch, fn)
    handle(ch, (e, ...args) => {
      if (away(e, ch)) return r.ask(ch, args)
      const mine = r.own(e.sender.id, ch, args)
      return mine ? mine.value : own(e, ...args)
    })
  }
  ipc.on = ((ch: string, fn: Listener) => on(ch, (e, ...args) => (away(e, ch) ? r.say(ch, args) : fn(e, ...args)))) as IpcMain['on']
}

export interface Captured {
  ask: (channel: string, args: unknown[]) => unknown
  say: (channel: string, args: unknown[]) => void
}

// Moteur : aucune page ne lui parle, ses réponses sont gardées ici et appelées par le tuyau. `send` = envoi vers la page 2.
export function captureIpc(ipc: Pick<IpcMain, 'handle' | 'on'>, send: (channel: string, args: unknown[]) => void): Captured {
  const handlers = new Map<string, Handler>()
  const listeners = new Map<string, Listener[]>()
  ipc.handle = (ch: string, fn: Handler) => void handlers.set(ch, fn)
  ipc.on = ((ch: string, fn: Listener) => {
    listeners.set(ch, [...(listeners.get(ch) ?? []), fn])
    return ipc
  }) as IpcMain['on']
  const sender = {
    id: 0,
    send: (ch: string, ...args: unknown[]) => send(ch, args),
    isDestroyed: () => false,
    setBackgroundThrottling: () => undefined // la page 2 n'est jamais ralentie (réglé par l'application)
  }
  const event = { sender } as unknown as IpcMainInvokeEvent & IpcMainEvent
  return {
    ask: (ch, args) => {
      const fn = handlers.get(ch)
      if (!fn) throw new Error(`demande inconnue : ${ch}`)
      return fn(event, ...args)
    },
    say: (ch, args) => listeners.get(ch)?.forEach((fn) => fn(event, ...args))
  }
}
