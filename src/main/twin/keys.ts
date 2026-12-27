// Clavier du mode 2J scindé, lu avant la page : F11, passage d'une partie à l'autre, clavier rendu à son joueur.
import type { WebContents } from 'electron'
import { replayKey } from '@shared/twin'

export interface KeyRules {
  full: () => void
  switchKey: () => string | null
  swap: () => void
  redirect: () => WebContents | null // vue à qui revient cette touche (null = celle-ci)
}

export function watchKeys(wc: WebContents, r: KeyRules): void {
  wc.on('before-input-event', (e, k) => {
    const press = k.type === 'keyDown' && !k.isAutoRepeat
    if (k.code === 'F11') {
      e.preventDefault()
      if (press) r.full()
      return
    }
    if (k.code === r.switchKey()) {
      e.preventDefault()
      if (press) r.swap()
      return
    }
    if (k.alt || k.meta || k.control) return // raccourcis de Windows
    const to = r.redirect()
    if (!to) return
    e.preventDefault()
    // La vue du joueur vient de reprendre le clavier ; la touche qui l'a rappelée lui est rejouée, les suivantes y vont seules.
    const keyCode = replayKey(k.code)
    if (keyCode && press) to.sendInputEvent({ type: 'keyDown', keyCode })
    if (keyCode && k.type === 'keyUp') to.sendInputEvent({ type: 'keyUp', keyCode })
  })
}
