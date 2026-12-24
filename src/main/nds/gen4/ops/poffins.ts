// Poffins de Platine : cuisson (vérification puis écran), don d'un Poffin, places dans la boîte.
// HeartGold numérote ses commandes autrement : rien ici (les réponses « rien » restent pour lui).
import type { Translate } from './types'

export const translatePoffins: Translate = (t) => {
  if (t.stdMsg) return null
  const { a, c, v, isVar, push } = t
  switch (c.cmd) {
    case 0x1d7: return push(['dspoffincook', a[0]]) // 0 seul, 1 en groupe
    case 0x1d8: return push(['dspoffincheck', v(0)])
    case 0x289: return push(['dspoffingive', v(0), ...[1, 2, 3, 4, 5, 6].flatMap((i) => [v(i), isVar(i) ? 1 : 0])])
    case 0x28a: return push(['dspoffinroom', v(0)])
    case 0x307: return push(['dspoffinfree', v(0)])
  }
  return null
}
