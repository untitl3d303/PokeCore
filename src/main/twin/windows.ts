// Mode 2J scindé : la deuxième fenêtre et sa place à l'écran, et les questions avant de fermer.
import { BrowserWindow, dialog, screen } from 'electron'
import { APP_NAME } from '@shared/constants'
import { tr } from '@shared/lang/tr'
import { loadWindowSettings } from '../windowSettings'

// Deux écrans : une fenêtre sur chacun. Un seul : côte à côte.
export function secondWindow(from: BrowserWindow): BrowserWindow {
  from.setFullScreen(false)
  const here = screen.getDisplayMatching(from.getBounds())
  const there = screen.getAllDisplays().find((d) => d.id !== here.id)
  const win = new BrowserWindow({ show: false, minWidth: 480, minHeight: 400, autoHideMenuBar: false, title: `${APP_NAME} 2`, backgroundColor: '#000000' })
  win.setMenuBarVisibility(false)
  const { width, height } = loadWindowSettings()
  const fit = (w: BrowserWindow, a: Electron.Rectangle, x: number, room: number): void => {
    const b = { width: Math.min(width, room), height: Math.min(height, a.height) }
    w.setBounds({ x: x + Math.floor((room - b.width) / 2), y: a.y + Math.floor((a.height - b.height) / 2), ...b })
  }
  if (there) {
    fit(from, here.workArea, here.workArea.x, here.workArea.width)
    fit(win, there.workArea, there.workArea.x, there.workArea.width)
  } else {
    const half = Math.floor(here.workArea.width / 2)
    fit(from, here.workArea, here.workArea.x, half)
    fit(win, here.workArea, here.workArea.x + half, half)
  }
  return win
}

const LOST = (): string => tr('Ce qui n’est pas sauvegardé sera perdu.', 'Unsaved progress will be lost.')
export const confirmLeave = (win: BrowserWindow | null, lost: boolean): Promise<boolean> =>
  confirm(win, tr('Quitter ferme aussi la partie 2.', 'Quitting also closes game 2.'), lost ? `${tr('La partie 2 n’est pas sauvegardée.', 'Game 2 is not saved.')} ${LOST()}` : '')
export const confirmLoss = (win: BrowserWindow | null, one: boolean, two: boolean): Promise<boolean> =>
  confirm(win, one && two ? tr('Les deux parties ne sont pas sauvegardées.', 'Neither game is saved.') : one ? tr('La partie 1 n’est pas sauvegardée.', 'Game 1 is not saved.') : tr('La partie 2 n’est pas sauvegardée.', 'Game 2 is not saved.'), LOST())

async function confirm(win: BrowserWindow | null, message: string, detail: string): Promise<boolean> {
  const options = { type: 'warning' as const, title: APP_NAME, message, detail, buttons: [tr('Fermer quand même', 'Close anyway'), tr('Annuler', 'Cancel')], defaultId: 1, cancelId: 1, noLink: true }
  return (await (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options))).response === 0
}
