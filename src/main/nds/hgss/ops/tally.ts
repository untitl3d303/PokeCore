// Comptes du {#Dex} (Prof. Orme, Prof. Chen, diplômes) : traduction des commandes.
import type { IrInstr } from '../../../../shared/scriptIr'
import { TALLY } from '../../../../shared/sinnohRun/johtoTally'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

export const translateTally: Translate = ({ c, a, v, push }) => {
  const ask = (what: number, into: number): undefined => push(['jotally', what, v(into)] as IrInstr)
  switch (c.cmd) {
    case 0x11e: return ask(TALLY.johtoSeen, 0)
    case 0x11f: return ask(TALLY.johtoOwned, 0)
    case 0x120: return ask(TALLY.nationalSeen, 0)
    case 0x121: return ask(TALLY.nationalOwned, 0)
    case 0x1e8: return ask(TALLY.johtoDone, 0)
    case 0x1e9: return ask(TALLY.nationalDone, 0)
    // appréciation : (dex de Johto ou national, réplique à dire, air joué)
    case HGSS_OWN + 0xf8: return push(['jorating', a[0] === 0 ? TALLY.johtoRating : TALLY.nationalRating, v(1), v(2)] as IrInstr)
  }
  return null
}
