import { app, screen, type BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { DEFAULT_WINDOW, normalizeWindow, type WindowSettings } from '@shared/settings'

function file(): string {
  return join(app.getPath('userData'), 'window.json')
}

export function loadWindowSettings(): WindowSettings {
  try {
    return normalizeWindow(JSON.parse(readFileSync(file(), 'utf-8')))
  } catch {
    return DEFAULT_WINDOW
  }
}

function save(s: WindowSettings): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file(), JSON.stringify(s), 'utf-8')
  } catch {
    // réglage non sauvegardé : il reste valable jusqu'à la fermeture
  }
}

// Le lanceur a sa propre petite fenêtre ; les réglages de taille / plein écran ne valent que pour le jeu.
// Assez large pour le style HUD (boutons du haut sur une ligne), réduit si l'écran est plus petit.
const LAUNCHER_WANTED = { width: 1280, height: 780 }
export function launcherSize(): { width: number; height: number } {
  const area = screen.getPrimaryDisplay().workAreaSize
  return {
    width: Math.min(LAUNCHER_WANTED.width, Math.round(area.width * 0.94)),
    height: Math.min(LAUNCHER_WANTED.height, Math.round(area.height * 0.92))
  }
}
const launcherWins = new Set<number>()

export function setWindowMode(win: BrowserWindow, mode: 'launcher' | 'game'): void {
  if (mode === 'launcher') {
    launcherWins.add(win.id)
    win.setFullScreen(false)
    const size = launcherSize()
    win.setContentSize(size.width, size.height)
    win.center()
  } else {
    launcherWins.delete(win.id)
    const s = loadWindowSettings()
    if (s.fullscreen) win.setFullScreen(true)
    else {
      win.setFullScreen(false)
      win.setContentSize(s.width, s.height)
      win.center()
    }
  }
}

export function currentWindowSettings(win: BrowserWindow): WindowSettings {
  if (launcherWins.has(win.id)) return loadWindowSettings()
  const [width, height] = win.getContentSize()
  return { width, height, fullscreen: win.isFullScreen() }
}

// Applique et sauvegarde la taille de la fenêtre et le plein écran.
export function applyWindowSettings(win: BrowserWindow, raw: unknown): WindowSettings {
  const s = normalizeWindow(raw)
  if (launcherWins.has(win.id)) {
    save(s) // dans le lanceur : on retient seulement, appliqué au lancement du jeu
    return s
  }
  if (s.fullscreen) {
    win.setFullScreen(true)
  } else {
    win.setFullScreen(false)
    win.setContentSize(s.width, s.height)
    win.center()
  }
  save(s)
  return s
}
