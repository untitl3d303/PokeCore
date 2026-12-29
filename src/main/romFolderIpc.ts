// Dossier de ROM : boîte de choix, relecture à la demande, et choix d'un autre fichier trouvé. Le dossier est retenu.
import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent, type OpenDialogOptions } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { dirname, join } from 'path'
import { IPC } from '@shared/api'
import { tr, trLang } from '@shared/lang/tr'
import type { RomImportResult } from '@shared/rom'
import type { FolderReport, FolderState } from '@shared/romFolder'
import { refreshLang } from './gameLang'
import { importUltra, ultraView } from './n3ds/ultraStore'
import { dsView, importDs } from './nds/dsStore'
import { scanFolder } from './romFolder'
import { applyFolder } from './romFolderApply'
import { importRomFile } from './romImport'
import { listRomEntries } from './romStore'
import { syncUltra } from './ultraSync'
import { importUnys } from './unysImport'

const file = (): string => join(app.getPath('userData'), 'romfolder.json')
let last: FolderReport | null = null // gardé en mémoire : rien n'est relu sans demande
let running: Promise<FolderState> | null = null

async function savedFolder(): Promise<string | null> {
  try {
    const f = (JSON.parse(await readFile(file(), 'utf-8')) as { folder?: unknown }).folder
    return typeof f === 'string' && f ? f : null
  } catch {
    return null
  }
}

const state = async (): Promise<FolderState> => ({ folder: await savedFolder(), report: last })

async function read(event: IpcMainInvokeEvent, folder: string): Promise<FolderState> {
  const send = (channel: string, v?: unknown): void => {
    if (!event.sender.isDestroyed()) event.sender.send(channel, v)
  }
  const lang = trLang()
  const report = await scanFolder(folder, lang, (done, total) => send(IPC.romFolderProgress, { done, total }))
  await applyFolder(report, lang, {
    regions: async () => (await listRomEntries()).map((e) => ({ region: e.region, status: e.status, sha1: e.info.sha1 })),
    ds: dsView,
    importRom: (p) => importRomFile(p, () => send(IPC.romExtract)),
    importDs,
    ultra: async () => ultraView(),
    importUltra,
    importUnys
  })
  await syncUltra()
  await refreshLang()
  last = report
  return state()
}

// Une seule lecture à la fois : un 2e clic attend la première.
const once = (run: () => Promise<FolderState>): Promise<FolderState> => (running ??= run().finally(() => (running = null)))

export function registerRomFolderIpc(): void {
  ipcMain.handle(IPC.romFolderGet, () => state())

  ipcMain.handle(IPC.romFolderPick, (event) =>
    once(async () => {
      const options: OpenDialogOptions = { title: tr('Choisir le dossier des ROM', 'Choose the ROM folder'), properties: ['openDirectory'] }
      const win = BrowserWindow.fromWebContents(event.sender)
      const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
      const folder = res.canceled ? undefined : res.filePaths[0]
      if (!folder) return state()
      await mkdir(dirname(file()), { recursive: true })
      await writeFile(file(), JSON.stringify({ folder }), 'utf-8')
      return read(event, folder)
    })
  )

  ipcMain.handle(IPC.romFolderRescan, (event) =>
    once(async () => {
      const folder = await savedFolder()
      return folder ? read(event, folder) : state()
    })
  )

  // Prendre un autre fichier trouvé : seulement un de ceux du dernier compte rendu.
  ipcMain.handle(IPC.romFolderUse, async (event, path: unknown): Promise<RomImportResult> => {
    if (!last?.found.some((r) => r.path === path)) return { status: 'canceled' }
    return importRomFile(path as string, () => event.sender.send(IPC.romExtract))
  })
}
