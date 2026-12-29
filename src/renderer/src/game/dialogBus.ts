import { createDialog, type DialogState } from '@shared/dialogMachine'
import { audio } from '../audio'
import { getDialogStyle } from './dialogStyle'
import { paginatePage } from './framePack'

// La boîte de dialogue de la fenêtre ; sa logique (pages, attentes, file) est dans shared/dialogMachine.
export type { DialogState }

// Noms insérés à l'affichage : {PLAYER} = nom choisi dans le lanceur, {RIVAL} = nom du rival.
let nameVars: Record<string, string> = { PLAYER: 'Red', RIVAL: 'Blue' }

export function setNameVars(vars: Record<string, string>): void {
  nameVars = { ...nameVars, ...vars }
}

export function fillText(text: string): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => nameVars[key] ?? (key.startsWith('STR') ? '...' : all))
}

const dialog = createDialog({
  setInterval: (fn, ms) => window.setInterval(fn, ms),
  clearInterval: (id) => window.clearInterval(id),
  speed: () => getDialogStyle().speed,
  now: () => performance.now(),
  beep: () => audio.se('select'),
  fill: fillText,
  paginate: paginatePage
})

export const subscribeDialog = dialog.subscribe
export const getDialogState = dialog.getState
export const isDialogOpen = (): boolean => dialog.getState().open
export const openDialog = dialog.open
export const openDialogAuto = dialog.openAuto
export const showDialogNow = dialog.showNow
export const waitDialogButton = dialog.waitButton
export const closeDialog = dialog.close
export const closeScriptDialog = dialog.closeScript
export const advance = dialog.advance
