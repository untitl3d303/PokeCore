import { app, BrowserWindow } from 'electron'
import { APP_NAME } from '@shared/constants'
import { registerIpc } from './ipc'
import { registerDuelIpc } from './duel'
import { launcherSize, setWindowMode } from './windowSettings'
import { applyPerfAtStartup } from './perfSettings'
import { startLog } from './logFile'
import { openGamePage, pagePrefs } from './page'
import { engineConfig, runEngine } from './twin/engine'
import { installTwinRouting } from './twin/host'
import { registerTwinIpc } from './twin/launch'
import { setMainWindow, twinWindow } from './twin/layout'
import { openTryout } from './twin/tryout'

// Moteur caché de la partie 2 (mode 2J scindé) : même programme, sans fenêtre ni rien de ce qui suit.
const engine = engineConfig()

// Une seule instance : un 2e lancement (double-clic en trop, raccourci) ramène la fenêtre déjà ouverte au lieu d'en
// ouvrir une autre (deux launchers écrivaient les mêmes sauvegardes). POKECOOP_MULTI=1 garde le test à 2 sur un PC.
const multi = process.env['POKECOOP_MULTI'] === '1'
if (!engine && !multi && !app.requestSingleInstanceLock()) {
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

if (engine) {
  runEngine(engine, registerGame)
} else {
  startLog() // journal pour les signalements de bug (avant tout le reste, pour voir les plantages au démarrage)
  applyPerfAtStartup() // moteur graphique / vsync : doit passer avant app.whenReady
  runGame()
}

function registerGame(): void {
  registerIpc()
  registerDuelIpc()
}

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
    webPreferences: pagePrefs()
  })

  mainWin = win
  win.setMenuBarVisibility(false)
  setWindowMode(win, 'launcher')
  win.once('ready-to-show', () => win.show())
  setMainWindow(win)
  openGamePage(win.webContents)
}

function runGame(): void {
  void app.whenReady().then(() => {
    installTwinRouting(twinWindow)
    registerGame()
    registerTwinIpc()
    createWindow()
    openTryout()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}