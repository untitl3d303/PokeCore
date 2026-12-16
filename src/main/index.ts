import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { APP_NAME } from '@shared/constants'
import { registerIpc } from './ipc'
import { registerDuelIpc } from './duel'
import { launcherSize, setWindowMode } from './windowSettings'
import { applyPerfAtStartup } from './perfSettings'
import { startLog, watchWindowLog } from './logFile'

// Une seule instance : un 2e lancement (double-clic en trop, raccourci) ramène la fenêtre déjà ouverte au lieu d'en
// ouvrir une autre (deux launchers écrivaient les mêmes sauvegardes). POKECOOP_MULTI=1 garde le test à 2 sur un PC.
const multi = process.env['POKECOOP_MULTI'] === '1'
if (!multi && !app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}
let mainWin: BrowserWindow | null = null
app.on('second-instance', () => {
  const win = mainWin && !mainWin.isDestroyed() ? mainWin : null
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
})

startLog() // journal pour les signalements de bug (avant tout le reste, pour voir les plantages au démarrage)
applyPerfAtStartup() // moteur graphique / vsync : doit passer avant app.whenReady

function createWindow(): void {
  const win = new BrowserWindow({
    useContentSize: true,
    width: launcherSize().width,
    height: launcherSize().height,
    minWidth: 720,
    minHeight: 560,
    show: false,
    // Pas de barre de menus « cachée » : avec autoHideMenuBar, la touche Alt (et souvent le retour par Alt+Tab)
    // donnait le clavier à cette barre invisible et le joueur ne pouvait plus bouger jusqu'au prochain Alt / Échap.
    // Menu caché sans autoHide : Alt ne fait plus rien, les raccourcis (Ctrl+R, Ctrl+Maj+I...) restent actifs.
    autoHideMenuBar: false,
    title: APP_NAME,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWin = win
  watchWindowLog(win.webContents)
  win.setMenuBarVisibility(false)
  setWindowMode(win, 'launcher')
  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    win.loadURL(devUrl)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  registerIpc()
  registerDuelIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})