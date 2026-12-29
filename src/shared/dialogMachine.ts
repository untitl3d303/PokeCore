// Boîte de dialogue du jeu, sans fenêtre : texte écrit lettre par lettre, pages, attentes des scripts.
// renderer/src/game/dialogBus la branche sur la fenêtre (minuteries, bip, vitesse d'écriture).

export interface DialogState {
  open: boolean
  text: string
  waiting: boolean
}

export interface DialogEnv {
  setInterval: (fn: () => void, ms: number) => number
  clearInterval: (id: number) => void
  speed: () => number // ms par lettre
  now: () => number // ms, même horloge que les appuis (event.timeStamp)
  beep: () => void // changement de page
  fill: (text: string) => string // noms insérés à l'affichage
  paginate?: (page: string) => string[] // cadres d'un autre jeu : page recoupée si elle ne tient pas dans sa boîte
}

export function splitPages(text: string): string[] {
  return text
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

// Texte qui finit par une page vide (\p sur GBA, \r ou \f sur DS) : la console attend une touche avant de continuer.
export const endsWithWait = (text: string): boolean => /\n\n\s*$/.test(text)

// Boîte en attente derrière une autre : ouverte par le joueur (`press`) ou par un script (`auto`).
type Box = { kind: 'press'; text: string; onClose?: () => void } | { kind: 'auto'; text: string; resolve: () => void }

export function createDialog(env: DialogEnv) {
  let pages: string[] = []
  let idx = 0
  let full = ''
  let shown = 0
  let timer: number | undefined
  let state: DialogState = { open: false, text: '', waiting: false }
  const listeners = new Set<() => void>()
  const queue: Box[] = []

  let kind: 'press' | 'auto' = 'auto' // qui ferme la boîte : le joueur (press) ou le script (auto)
  let onDone: (() => void) | undefined
  let autoResolve: (() => void) | undefined // mode « auto » : résolu quand la dernière page est écrite
  let buttonResolve: (() => void) | undefined // résolu quand le joueur appuie sur une touche
  let lastPrinted = false
  let endWait = false // la dernière page attend aussi une touche (fin de texte avec attente)
  let read = false // cette attente-là est passée : le « attendre une touche » du script n'en demande pas une autre
  let readySince = 0 // début de la page, puis début de l'attente : un appui fait avant ne compte pas

  function setState(next: DialogState): void {
    if (next.waiting && !state.waiting) readySince = env.now()
    state = next
    listeners.forEach((l) => l())
  }

  function stopTimer(): void {
    if (timer !== undefined) {
      env.clearInterval(timer)
      timer = undefined
    }
  }

  function subscribe(l: () => void): () => void {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }

  function resolveAuto(): void {
    const r = autoResolve
    autoResolve = undefined
    lastPrinted = true
    r?.()
  }

  // Page entièrement écrite : en mode « auto », la dernière page n'attend pas de touche
  // (comme message + waitmessage du jeu) ; les autres pages et le mode normal attendent une touche.
  function finishPrinted(): void {
    if (idx >= pages.length - 1 && autoResolve && !endWait) {
      setState({ open: true, text: full, waiting: false })
      resolveAuto()
      return
    }
    setState({ open: true, text: full, waiting: true })
  }

  function startPage(): void {
    stopTimer()
    full = pages[idx]
    shown = 0
    readySince = env.now()
    setState({ open: true, text: '', waiting: false })
    timer = env.setInterval(() => {
      shown++
      if (shown >= full.length) {
        stopTimer()
        finishPrinted()
      } else {
        setState({ open: true, text: full.slice(0, shown), waiting: false })
      }
    }, env.speed())
  }

  // La boîte en cours ne peut pas être remplacée : le joueur ne l'a pas fini de lire.
  const unread = (): boolean => state.open && (kind === 'press' || state.waiting || timer !== undefined)

  function start(box: Box): void {
    const text = env.fill(box.text)
    pages = env.paginate ? splitPages(text).flatMap(env.paginate) : splitPages(text)
    endWait = box.kind === 'auto' && endsWithWait(text)
    kind = box.kind
    read = false
    lastPrinted = false
    idx = 0
    onDone = box.kind === 'press' ? box.onClose : undefined
    autoResolve = box.kind === 'auto' ? box.resolve : undefined
    buttonResolve = undefined
    startPage()
  }

  // texte vide : rien à lire, la suite s'enchaîne tout de suite
  const empty = (text: string): boolean => splitPages(env.fill(text)).length === 0
  const done = (box: Box): void => (box.kind === 'press' ? box.onClose?.() : box.resolve())

  // Libère ceux qui attendaient la boîte remplacée : sinon leur script attendrait pour toujours.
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

  // Ferme la boîte à l'écran (la file reste).
  function hide(): void {
    stopTimer()
    onDone = undefined
    lastPrinted = false
    read = false
    pages = []
    setState({ open: false, text: '', waiting: false })
  }

  function next(): void {
    if (state.open) return // la suite d'une boîte lue en a ouvert une : la file attend
    const box = queue.shift()
    if (box) start(box)
  }

  // Met la boîte à l'écran, ou derrière celle que le joueur est en train de lire (elle ne disparaît jamais sous ses yeux).
  function push(box: Box): void {
    if (empty(box.text)) {
      done(box)
      return
    }
    // un script qui enchaîne ses propres messages remplace le sien, comme sur la console
    if (unread() && !(box.kind === 'auto' && kind === 'auto')) {
      queue.push(box)
      return
    }
    const waiters = takeWaiters()
    stopTimer()
    start(box)
    waiters()
  }

  // onClose : appelée quand le joueur a lu la dernière page (utile pour enchaîner sur un choix).
  function open(text: string, onClose?: () => void): void {
    push({ kind: 'press', text, onClose })
  }

  // Affiche un texte sans attendre de touche sur la dernière page ; résolu quand tout est écrit.
  function openAuto(text: string): Promise<void> {
    return new Promise<void>((resolve) => push({ kind: 'auto', text, resolve }))
  }

  // Texte affiché d'un coup, sans écriture ni attente (points de la pêche) ; une touche ne le ferme pas.
  function showNow(text: string): void {
    stopTimer()
    if (state.open && kind === 'press') queue.unshift({ kind: 'press', text: pages.slice(idx).join('\n\n'), onClose: onDone })
    const waiters = takeWaiters()
    onDone = undefined
    kind = 'auto'
    pages = [text]
    idx = 0
    full = text
    shown = text.length
    lastPrinted = true
    endWait = false
    read = false
    setState({ open: true, text, waiting: false })
    waiters()
  }

  // Attend que le joueur appuie sur une touche (le texte reste affiché avec ▼), puis ferme la boîte.
  function waitButton(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (!state.open) {
        resolve()
        return
      }
      if (read) {
        hide()
        resolve()
        next()
        return
      }
      buttonResolve = resolve
      if (lastPrinted) setState({ open: true, text: full, waiting: true })
    })
  }

  // Fin d'un script ou closemessage : ferme la boîte du script ; un message pas encore lu reste.
  function closeScript(): void {
    if (state.open && kind === 'press') return
    const waiters = takeWaiters()
    hide()
    waiters()
    next()
  }

  // Ferme tout (changement d'écran) : personne ne doit rester bloqué.
  function close(): void {
    const waiters = takeWaiters()
    const dropped = queue.splice(0)
    hide()
    waiters()
    for (const box of dropped) if (box.kind === 'auto') box.resolve()
  }

  // at : instant de l'appui ; un appui fait avant que la page soit là (ou avant qu'elle attende) ne compte pas.
  function advance(at?: number): void {
    if (!state.open || (at !== undefined && at <= readySince)) return
    if (!state.waiting) {
      // en cours d'écriture : on affiche tout le texte tout de suite ; texte « auto » déjà écrit : on attend le script
      if (timer === undefined) return
      stopTimer()
      shown = full.length
      finishPrinted()
      return
    }
    if (idx < pages.length - 1) {
      idx++
      // page suivante : bip de la ROM (attente ▼ 0x80055A0 : A ou B -> PlaySE 5) ; la fermeture en fin de message est muette comme waitbuttonpress
      env.beep()
      startPage()
      return
    }
    if (autoResolve) {
      // attente en fin de texte : le script reprend, le texte reste affiché jusqu'à sa commande suivante
      read = true
      setState({ open: true, text: full, waiting: false })
      resolveAuto()
      return
    }
    const cb = onDone
    const b = buttonResolve
    buttonResolve = undefined
    hide()
    b?.()
    cb?.()
    next()
  }

  return { subscribe, getState: (): DialogState => state, open, openAuto, showNow, waitButton, closeScript, close, advance }
}

export type Dialog = ReturnType<typeof createDialog>
