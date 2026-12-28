// Mode 2J scindé, à l'écran : deux vues du jeu dans la fenêtre principale (écran scindé), ou la deuxième dans sa propre
// fenêtre. Une vue change de fenêtre sans être rechargée : la partie continue.
import { app, BrowserWindow, dialog, WebContentsView } from 'electron'
import { IPC } from '@shared/api'
import { APP_NAME } from '@shared/constants'
import { tr } from '@shared/lang/tr'
import { DEFAULT_WINDOW, type WindowSettings } from '@shared/settings'
import { keyOwner, musicOn, splitRects, type Part, type TwinInput, type TwinMode, type TwinSettings, type TwinState } from '@shared/twin'
import { loadGamePage, openGamePage, pagePrefs } from '../page'
import { saveStatus } from '../saveStore'
import { setWindowMode } from '../windowSettings'
import { attachTwinView, onTwinLost, startTwin, stopTwin, twinUnsaved } from './host'
import { watchKeys } from './keys'
import type { Player } from './playerDir'
import { loadTwinSettings, saveTwinSettings } from './twinSettings'
import { confirmLeave, confirmLoss, secondWindow } from './windows'

export interface TwinConfig {
  mode: TwinMode
  link: boolean
  player: Player
  inputs: [TwinInput, TwinInput]
}

let main: BrowserWindow | null = null
let second: BrowserWindow | null = null // deux fenêtres : celle de la partie 2
let first: WebContentsView | null = null // reste en place si la partie 2 se ferme : la partie 1 continue seule
let other: WebContentsView | null = null
let cfg: TwinConfig | null = null // null = pas de deuxième partie
let active: Part = 0
let front = true
let closing = false
const typing: [boolean, boolean] = [false, false]

export function setMainWindow(win: BrowserWindow): void {
  main = win
  win.on('resize', place)
  win.on('focus', () => focusIn(win))
  win.on('close', (e) => askClose(e, 'app'))
  win.on('closed', () => {
    first?.webContents.close() // une vue ne se ferme pas avec sa fenêtre
    first = main = null
  })
}

const viewOf = (p: Part): WebContentsView | null => (p === 0 ? first : other)
const windowOf = (p: Part): BrowserWindow | null => (p === 1 && second ? second : main)
const partOf = (id: number): Part | null => (first?.webContents.id === id ? 0 : other?.webContents.id === id ? 1 : null)

function stateOf(part: Part): TwinState | null {
  if (!cfg) return null
  const s = loadTwinSettings()
  const { mode, link, inputs } = cfg
  return {
    mode, link, part, active, front, switchKey: s.switchKey,
    music: musicOn(s.music, mode, active, part),
    input: mode === 'duo' ? inputs[part] : null,
    otherInput: mode === 'duo' ? inputs[part === 0 ? 1 : 0] : null
  }
}

function tell(): void {
  for (const p of [0, 1] as const) {
    const wc = viewOf(p)?.webContents
    if (wc && !wc.isDestroyed()) wc.send(IPC.twinState, stateOf(p))
  }
}

function place(): void {
  if (!main || main.isDestroyed() || !first) return
  const [w, h] = main.getContentSize()
  if (other && !second) {
    const [a, b] = splitRects(w, h, loadTwinSettings().cut)
    first.setBounds(a)
    other.setBounds(b)
    return
  }
  first.setBounds({ x: 0, y: 0, width: w, height: h })
  if (!other || !second || second.isDestroyed()) return
  const [w2, h2] = second.getContentSize()
  other.setBounds({ x: 0, y: 0, width: w2, height: h2 })
}

// ---- clavier et partie active

function focusPart(p: Part): void {
  const win = windowOf(p)
  if (!win || win.isDestroyed()) return
  if (!win.isFocused()) win.focus()
  viewOf(p)?.webContents.focus()
}

function setActive(p: Part): void {
  if (cfg?.mode !== 'solo' || active === p) return
  active = p
  tell()
}

function swap(): void {
  const next: Part = active === 0 ? 1 : 0
  setActive(next)
  focusPart(next)
}
// À la manette : seule la partie active la lit, l'autre ne peut pas voler la main.
export function swapTwin(senderId: number): void {
  if (cfg?.mode === 'solo' && partOf(senderId) === active) swap()
}

// La fenêtre revient au premier plan (Alt+Tab, clic sur son bord) : le clavier va à la bonne vue, pas à la page vide dessous.
function focusIn(win: BrowserWindow): void {
  if (!first) return
  if (win === second) return void other?.webContents.focus()
  const owner = cfg ? keyOwner(cfg.mode, active, cfg.inputs) : 0
  viewOf(owner === 1 && !second ? 1 : 0)?.webContents.focus()
}

function toggleFull(p: Part): void {
  const win = windowOf(p)
  win?.setFullScreen(!win.isFullScreen())
}

function makeView(part: Part, partition?: string): WebContentsView {
  const view = new WebContentsView({ webPreferences: { ...pagePrefs(), backgroundThrottling: false, ...(partition ? { partition } : {}) } })
  view.setBackgroundColor('#0f172a')
  const wc = view.webContents
  wc.on('focus', () => setActive(part)) // un clic dans une partie suffit à la jouer
  watchKeys(wc, {
    full: () => toggleFull(part),
    switchKey: () => (cfg?.mode === 'solo' ? loadTwinSettings().switchKey : null),
    swap,
    // le clavier est à l'autre joueur, sauf si l'on écrit ici
    redirect: () => {
      const owner = cfg?.mode === 'duo' && !typing[part] ? keyOwner('duo', active, cfg.inputs) : null
      if (owner === null || owner === part) return null
      focusPart(owner)
      return viewOf(owner)?.webContents ?? null
    }
  })
  return view
}

// ---- ouverture, changement de disposition, fermeture

export async function openTwin(c: TwinConfig): Promise<void> {
  if (!main || cfg) throw new Error(tr('Une deuxième partie est déjà ouverte.', 'A second game is already open.'))
  await startTwin(c.player) // en cas d'échec, le lanceur n'a pas bougé
  try {
    await showTwin(main, c)
  } catch (e) {
    await stopTwin() // jamais de moteur qui tourne sans sa page
    throw e
  }
}

async function showTwin(win: BrowserWindow, c: TwinConfig): Promise<void> {
  // l'ancienne page rend sa connexion avant que la nouvelle prenne la sienne ; -3 : elle chargeait encore, elle est coupée
  await (first ?? win).webContents.loadURL('about:blank').catch(() => undefined)
  if (first) loadGamePage(first.webContents)
  else {
    first = makeView(0)
    win.contentView.addChildView(first)
    openGamePage(first.webContents)
  }
  cfg = c
  active = 0
  other = makeView(1, `persist:${c.player.kind === 'guest' ? `invite-${c.player.id}` : 'partie2'}`)
  attachTwinView(other.webContents) // avant le chargement : la première demande de la page part déjà au moteur 2
  arrange()
  openGamePage(other.webContents)
  if (!second) win.setFullScreen(true)
  focusPart(0)
  tell()
}

function arrange(): void {
  if (!main || !other) return
  if (loadTwinSettings().view === 'windows') {
    if (!second) {
      const win = (second = secondWindow(main))
      win.on('resize', place)
      win.on('focus', () => focusIn(win))
      win.on('close', (e) => askClose(e, 'second'))
      win.contentView.addChildView(other)
      win.showInactive()
    }
  } else {
    main.contentView.addChildView(other)
    dropSecond()
  }
  place()
}

function dropSecond(): void {
  const win = second
  second = null
  if (win && !win.isDestroyed()) win.destroy()
}

export function changeTwin(change: Partial<TwinSettings>): TwinSettings {
  const s = saveTwinSettings({ ...loadTwinSettings(), ...change })
  if (cfg) {
    arrange()
    tell()
  }
  return s
}

// La partie 2 s'en va, la partie 1 continue seule dans toute la fenêtre.
export async function closeTwin(): Promise<void> {
  if (!cfg) return
  cfg = null
  active = 0
  typing.fill(false)
  const view = other
  other = null
  if (view) {
    windowOf(1)?.contentView.removeChildView(view)
    view.webContents.close()
  }
  dropSecond()
  place()
  tell()
  await stopTwin()
}

function askClose(e: Electron.Event, what: 'app' | 'second'): void {
  if (!cfg) return
  e.preventDefault()
  if (closing) return
  closing = true
  void (async () => {
    const lost = [(await saveStatus()).dirty, await twinUnsaved()]
    if (what === 'second') lost[0] = false // fermer la fenêtre 2 ne ferme pas la partie 1
    if ((lost[0] || lost[1]) && !(await confirmLoss(main, lost[0], lost[1]))) return
    await closeTwin()
    if (what === 'app') main?.close()
  })()
    .catch((err) => console.error('[partie 2] fermeture', err))
    .finally(() => (closing = false))
}

onTwinLost(() => {
  void closeTwin()
  if (!main || main.isDestroyed()) return
  void dialog.showMessageBox(main, { type: 'error', title: APP_NAME, message: tr('La partie 2 s’est arrêtée.', 'Game 2 has stopped.'), detail: tr('La partie 1 continue. Dans la partie 2, ce qui n’était pas sauvegardé est perdu.', 'Game 1 goes on. Unsaved progress in game 2 is lost.') })
})

app.on('browser-window-focus', () => setFront(true))
app.on('browser-window-blur', () => setTimeout(() => setFront(BrowserWindow.getFocusedWindow() !== null), 60)) // d'une fenêtre à l'autre : pas de coupure
function setFront(on: boolean): void {
  if (front === on) return
  front = on
  if (cfg) tell()
}

// ---- demandes des pages (reçues par launch.ts)

// Un joueur quitte sa partie. Partie 2 : la 1 continue seule. Partie 1 : c'est elle qui rouvre le lanceur, les deux se ferment.
export async function leaveTwin(senderId: number): Promise<boolean> {
  const p = partOf(senderId)
  if (!cfg || p === null) return true
  if (p === 0) {
    const lost = await twinUnsaved()
    if ((lost || cfg?.mode === 'duo') && !(await confirmLeave(main, lost))) return false
  }
  await closeTwin()
  return true
}

export const twinStateFor = (senderId: number): TwinState | null => {
  const p = partOf(senderId)
  return p === null ? null : stateOf(p)
}

// « Ensemble » : ce qu'une moitié dit à l'autre.
export function tellOther(senderId: number, data: unknown): void {
  const p = partOf(senderId)
  if (p !== null && cfg?.link) viewOf(p === 0 ? 1 : 0)?.webContents.send(IPC.twinNet, data)
}

export function setTyping(senderId: number, on: boolean): void {
  const p = partOf(senderId)
  if (p !== null) typing[p] = on
}

// Taille et plein écran demandés par une vue : elle partage sa fenêtre, seul le plein écran a un sens. Autre page : null.
export function twinWindow(senderId: number, channel: string, [arg]: unknown[]): { value: unknown } | null {
  if (channel !== IPC.windowMode && channel !== IPC.windowSet && channel !== IPC.windowGet) return null
  const p = partOf(senderId)
  const win = p === null ? null : windowOf(p)
  if (!win) return null
  if (channel === IPC.windowMode) {
    if (!cfg) setWindowMode(win, arg === 'game' ? 'game' : 'launcher')
    return { value: undefined }
  }
  if (channel === IPC.windowSet && typeof arg === 'object' && arg) win.setFullScreen((arg as WindowSettings).fullscreen === true)
  const [width, height] = win.getContentSize()
  return { value: { ...DEFAULT_WINDOW, width, height, fullscreen: win.isFullScreen() } satisfies WindowSettings }
}
