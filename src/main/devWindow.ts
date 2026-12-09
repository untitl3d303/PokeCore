import { tr } from '@shared/lang/tr'
import { app, BrowserWindow } from 'electron'
import { join } from 'path'

// Menu développeur dans sa propre fenêtre : on peut jouer pendant qu'il est ouvert.
let win: BrowserWindow | null = null

export function openDevWindow(): void {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore()
    win.focus()
    return
  }
  win = new BrowserWindow({
    width: 780,
    height: 900,
    title: tr('Menu développeur', 'Developer menu'),
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) void win.loadURL(`${devUrl}#dev`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'dev' })
  win.on('closed', () => {
    win = null
  })
}
