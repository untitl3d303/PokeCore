// Petits restes de Platine (diplômes, Journal, mots, anniversaire) : commandes -> instructions du moteur.
// Essayé avant les autres sujets.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from './types'

export const translateSmalls: Translate = (t) => {
  if (t.stdMsg) return null // HeartGold : pas ici
  const { v } = t
  const op = (name: string, ...args: number[]): undefined => t.push([name, ...args] as IrInstr)
  // écran des mots : sans les listes de la ROM, les anciens sujets gardent la main (saisie au clavier)
  const words = (): number[] | undefined => t.items()?.banks.words
  const lists = (w: number[]): number[] => w.map((b) => t.text(b, 0))
  switch (t.c.cmd) {
    case 0x1ea: return t.push(['dss_diploma', 0]) // {#Dex} de Sinnoh
    case 0x1eb: return t.push(['dss_diploma', 1]) // National
    case 0x1cc: return op('dss_journal') // le Journal vient d'être donné
    case 0x1cd: return op('dss_journal', v(0), v(1)) // évènement, précision
    case 0x282: return op('dss_birthday', v(0))
    case 0x243: case 0x244: case 0x245: case 0x27d: case 0x27f: {
      const w = words()
      if (!w) return null
      if (t.c.cmd === 0x243) return op('dss_word', v(1), v(2), 0, ...lists(w))
      if (t.c.cmd === 0x244) return op('dss_word', v(1), v(2), v(3), ...lists(w))
      if (t.c.cmd === 0x245) return op('dss_wordbuf', v(0), v(1))
      // liste des mots à la mode : la dixième après les noms des groupes
      if (t.c.cmd === 0x27d) return op('dss_wordlearn', v(0), v(1), t.text(w[10], 0))
      return op('dss_wordsall', v(0))
    }
  }
  return null
}
