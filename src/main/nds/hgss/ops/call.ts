// Numéros de téléphone dans les scripts de HeartGold : déjà enregistré (0x93), revanche demandée (0x8e, rend le
// dresseur à affronter), fin de la revanche (0x1ce).
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

export const translateCall: Translate = ({ c, a, v, isVar, push, phoneRow }) => {
  switch (c.cmd) {
    case HGSS_OWN + 0x93: return isVar(0) ? null : push(['jocallhas', v(1), a[0]])
    case HGSS_OWN + 0x8e: {
      const row = isVar(0) ? null : phoneRow?.(a[0])
      return row ? push(['jocallrematch', v(1), a[0], ...row] as IrInstr) : null // table absente : aucune revanche
    }
    case HGSS_OWN + 0x1ce: return isVar(0) ? null : push(['jocallend', a[0]])
  }
  return null
}
