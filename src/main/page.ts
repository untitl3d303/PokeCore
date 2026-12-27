// Page du jeu : mêmes réglages de sécurité et même chargement pour la fenêtre normale et les deux vues du mode 2J scindé.
import { app, shell, type WebContents, type WebPreferences } from 'electron'
import { join } from 'path'
import { watchWindowLog } from './logFile'

export const pagePrefs = (): WebPreferences => ({
  preload: join(__dirname, '../preload/index.js'),
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false
})

export function openGamePage(wc: WebContents): void {
  watchWindowLog(wc)
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  loadGamePage(wc)
}

export function loadGamePage(wc: WebContents): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) void wc.loadURL(devUrl)
  else void wc.loadFile(join(__dirname, '../renderer/index.html'))
}
