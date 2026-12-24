// Demandes de ops/extras à la fenêtre : mot écrit par le joueur, PC, attaques à réapprendre.
import { tr } from '@shared/lang/tr'
import type { HostPart } from './types'

export const extrasHost: HostPart = (op, args, d) => {
  switch (op) {
    case 'word': // le mot est rangé dans la liste reçue ; rien = annulé
      if (d.silent || !d.askName) return 0
      return d.askName(tr('Écris un mot', 'Type a word'), '').then((word) => {
        if (word?.trim()) (args[0] as string[]).push(word.trim())
        return 0
      })
    case 'save': // la vraie sauvegarde : 1 seulement si elle a réussi
      return d.silent || !d.save ? 0 : d.save().then(() => 1, () => 0)
    case 'pc':
      if (!d.silent) d.openPc?.()
      return 0
    case 'hasReminder':
      return window.api.relearnInfo(Number(args[0])).then((i) => (i && !i.egg && i.moves.length > 0 ? 1 : 0))
  }
  return null
}
