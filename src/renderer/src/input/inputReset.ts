// Remise à zéro des entrées (touches tenues du clavier et de la manette).
// Un keyup perdu (Alt+Tab, fenêtre quittée, menu ouvert pendant qu'une touche était tenue) laissait le jeu croire
// qu'une touche était encore enfoncée, ou au contraire oublier une touche tenue. On repart d'un état propre :
// - quand la fenêtre perd ou reprend la main (blur / focus / visibilitychange) ;
// - quand un menu s'ouvre ou se ferme (controls.setControlsPaused).

const listeners = new Set<() => void>()

export function onInputReset(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetInput(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch (e) {
      console.error('[entrées] remise à zéro', e)
    }
  }
}

export function isTextField(el: Element): boolean {
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable) return true
  if (tag !== 'INPUT') return false
  const type = ((el as HTMLInputElement).type || 'text').toLowerCase()
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'range'].includes(type)
}

// Rend le clavier au jeu : un bouton resté sélectionné après un menu (clic souris) prendrait Entrée / Espace
// et rouvrirait ce menu au lieu de parler. Un champ texte en cours de saisie garde la main.
export function focusGame(): void {
  const a = document.activeElement as HTMLElement | null
  if (!a || a === document.body || isTextField(a)) return
  a.blur()
}

let installed = false
export function installInputReset(): void {
  if (installed || typeof window === 'undefined') return // tests sans navigateur
  installed = true
  window.addEventListener('blur', resetInput)
  window.addEventListener('focus', resetInput)
  document.addEventListener('visibilitychange', resetInput)
}
installInputReset()
