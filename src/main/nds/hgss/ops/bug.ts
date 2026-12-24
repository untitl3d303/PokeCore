// Concours de capture d'insectes : ses commandes, et ce qui change de sens dans son fichier de scripts.
import type { IrInstr } from '../../../../shared/scriptIr'
import { sinnohFlag } from '../../../../shared/sinnohFlags'
import { NAMES_BASE } from '../../gen4/gen4ScriptCompile'
import { ROM_BASE } from '../../../../shared/scriptIr'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const CONTEST_FILE = 151
const NAMES_LINE = 78 // banque du concours : les dix participants
const DONE_TODAY = 0xaa7 // drapeau « concours déjà fait aujourd'hui »

export const translateBug: Translate = ({ c, a, v, file, bank, push, text, items }) => {
  if (file !== CONTEST_FILE) return null
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  switch (c.cmd) {
    case HGSS_OWN + 0x311: return a[0] === 0 ? op('jobugstart', v(1)) : op('jobugend')
    case HGSS_OWN + 0x312: {
      const classes = items()?.banks.classes
      return classes === undefined || classes < 0 ? 'stop' : op('jobugwinner', a[0], text(bank, NAMES_LINE), text(classes, 0), ROM_BASE + NAMES_BASE)
    }
    case HGSS_OWN + 0x313: return op('jobugjudge', v(0), v(1), v(2))
    case HGSS_OWN + 0x314: return op('jobugmonnick', a[0], v(1))
    case HGSS_OWN + 0x315: return op('jobugtime', a[0])
    case HGSS_OWN + 0x316: return op('jobugrival', v(0), v(1))
    case 0xbb: return op('jobugnick')
    case 0x247: return op('jobuglead', v(0)) // le premier en état de combattre, celui qu'on emmène
    case 0x20: return a[0] === DONE_TODAY ? push(['jobugdaily', sinnohFlag(a[0])] as unknown as IrInstr, ['checkflag', sinnohFlag(a[0])]) : null
  }
  return null
}
