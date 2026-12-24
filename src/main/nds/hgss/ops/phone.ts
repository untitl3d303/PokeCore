// Appels de l'histoire : le script commun sonne, assombrit l'écran puis ouvre le téléphone ; ici la conversation.
// Le correspondant et l'appel voulu sont dans les variables 0x8004 et 0x8006 (voir shared/sinnohRun/johtoPhone).
import { ROM_BASE, type IrInstr } from '../../../../shared/scriptIr'
import { NAMES_BASE } from '../../gen4/gen4ScriptCompile'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

// banques des répliques de Maman, d'Orme, de Chen et de Baoba (vérifiées contre la table de la ROM : hgssPhone.test)
const BANKS = [664, 716, 666, 667]

export const translatePhone: Translate = ({ c, push, text }) =>
  c.cmd === HGSS_OWN + 0x1af ? push(['jophone', ROM_BASE + NAMES_BASE, ...BANKS.map((bank) => text(bank, 0))] as IrInstr) : null
