import { audio } from '../audio'
import { getDialogStyle } from './dialogStyle'

export interface DialogState {
  open: boolean
  text: string
  waiting: boolean
}

let pages: string[] = []
let idx = 0
let full = ''
let shown = 0
let timer: number | undefined
let state: DialogState = { open: false, text: '', waiting: false }
const listeners = new Set<() => void>()

let onDone: (() => void) | undefined
let autoResolve: (() => void) | undefined // mode « auto » : résolu quand la dernière page est écrite
let buttonResolve: (() => void) | undefined // résolu quand le joueur appuie sur une touche
let lastPrinted = false

function setState(next: DialogState): void {
  state = next
  listeners.forEach((l) => l())
}

function stopTimer(): void {
  if (timer !== undefined) {
    window.clearInterval(timer)
    timer = undefined
  }
}

export function subscribeDialog(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function getDialogState(): DialogState {
  return state
}

export function isDialogOpen(): boolean {
  return state.open
}

// Page entièrement écrite : en mode « auto », la dernière page n'attend pas de touche
// (comme message + waitmessage du jeu) ; les autres pages et le mode normal attendent une touche.
function finishPrinted(): void {
  if (idx >= pages.length - 1 && autoResolve) {
    const r = autoResolve
    autoResolve = undefined
    lastPrinted = true
    setState({ open: true, text: full, waiting: false })
    r()
    return
  }
  setState({ open: true, text: full, waiting: true })
}

function startPage(): void {
  stopTimer()
  full = pages[idx]
  shown = 0
  setState({ open: true, text: '', waiting: false })
  timer = window.setInterval(() => {
    shown++
    if (shown >= full.length) {
      stopTimer()
      finishPrinted()
    } else {
      setState({ open: true, text: full.slice(0, shown), waiting: false })
    }
  }, getDialogStyle().speed)
}

// Noms insérés à l'affichage : {PLAYER} = nom choisi dans le lanceur, {RIVAL} = nom du rival.
let nameVars: Record<string, string> = { PLAYER: 'Red', RIVAL: 'Blue' }

export function setNameVars(vars: Record<string, string>): void {
  nameVars = { ...nameVars, ...vars }
}

export function fillText(text: string): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => nameVars[key] ?? (key.startsWith('STR') ? '...' : all))
}

function splitPages(text: string): string[] {
  return fillText(text)
    .split('\n\n')
    .flatMap((p) => {
      // Émeraude : pages de 3 lignes (\l = attendre A puis défiler) -> morceaux de 2 lignes, A entre chaque
      const lines = p.split('\n')
      const out: string[] = []
      for (let i = 0; i < lines.length; i += 2) out.push(lines.slice(i, i + 2).join(' ').trim())
      return out
    })
    .filter((p) => p.length > 0)
}

// onClose : appelée quand le joueur a lu la dernière page (utile pour enchaîner sur un choix).
export function openDialog(text: string, onClose?: () => void): void {
  const waiters = takeWaiters()
  onDone = onClose
  lastPrinted = false
  pages = splitPages(text)
  if (pages.length > 0) {
    idx = 0
    startPage()
  } else onDone = undefined
  waiters()
  if (pages.length === 0) onClose?.() // texte vide : rien à lire, la suite s'enchaîne tout de suite
}

// Une nouvelle boîte remplace l'ancienne (ex. « REPOUSSE dissipé » pendant le texte d'un PNJ) : ceux qui attendaient
// l'ancienne sont libérés, sinon leur script attendrait pour toujours et le joueur resterait bloqué.
function takeWaiters(): () => void {
  const a = autoResolve
  const b = buttonResolve
  autoResolve = undefined
  buttonResolve = undefined
  return () => {
    a?.()
    b?.()
  }
}

export function closeDialog(): void {
  stopTimer()
  onDone = undefined
  lastPrinted = false
  pages = []
  const a = autoResolve
  const b = buttonResolve
  autoResolve = undefined
  buttonResolve = undefined
  setState({ open: false, text: '', waiting: false })
  a?.() // personne ne doit rester bloqué sur une boîte fermée
  b?.()
}

export function advance(): void {
  if (!state.open) return
  if (!state.waiting) {
    // en cours d'écriture : on affiche tout le texte tout de suite ; texte « auto » déjà écrit : on attend le script
    if (timer === undefined) return
    stopTimer()
    shown = full.length
    finishPrinted()
    return
  }
  if (buttonResolve) {
    const b = buttonResolve
    buttonResolve = undefined
    closeDialog()
    b()
    return
  }
  idx++
  if (idx >= pages.length) {
    const cb = onDone
    onDone = undefined
    closeDialog()
    cb?.()
    return
  }
  // page suivante : bip de la ROM (attente ▼ 0x80055A0 : A ou B -> PlaySE 5) ; la fermeture en fin de message est muette comme waitbuttonpress
  audio.se('select')
  startPage()
}

// Affiche un texte sans attendre de touche sur la dernière page ; résolu quand tout est écrit.
export function openDialogAuto(text: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const waiters = takeWaiters()
    onDone = undefined
    pages = splitPages(text)
    if (pages.length === 0) resolve()
    else {
      autoResolve = resolve
      lastPrinted = false
      idx = 0
      startPage()
    }
    waiters()
  })
}

// Texte affiché d'un coup, sans écriture ni attente (points de la pêche) ; une touche ne le ferme pas.
export function showDialogNow(text: string): void {
  stopTimer()
  const waiters = takeWaiters()
  onDone = undefined
  pages = [text]
  idx = 0
  full = text
  shown = text.length
  lastPrinted = true
  setState({ open: true, text, waiting: false })
  waiters()
}

// Attend que le joueur appuie sur une touche (le texte reste affiché avec ▼), puis ferme la boîte.
export function waitDialogButton(): Promise<void> {
  return new Promise<void>((resolve) => {
    if (!state.open) {
      resolve()
      return
    }
    buttonResolve = resolve
    if (lastPrinted) setState({ open: true, text: full, waiting: true })
  })
}
