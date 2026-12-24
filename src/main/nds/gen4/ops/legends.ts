// Commandes des légendaires (Platine seulement) : commandes DS -> instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { sinnohFlag } from '../../../../shared/sinnohFlags'
import { DAILY_FLAG, GAME_CLEAR_FLAG } from '../../../../shared/sinnohRun/legends'
import type { Translate } from './types'

// commande -> instruction, rangs des arguments passés
const SIMPLE: Record<number, [string, ...number[]]> = {
  0x208: ['dspreview', 0], 0x209: ['dspreviewend'],
  0x26b: ['dshasregis', 0], 0x32c: ['dsregidot', 0], 0x32f: ['dsholds', 0, 1], 0x337: ['dshasseen', 0, 1],
  0x302: ['dsformsowned', 0, 1, 2, 3, 4], 0x303: ['dsformcount', 0, 1], 0x304: ['dssetform', 0, 1, 3], 0x305: ['dsform', 0, 1], 0x95: ['dsform', 0, 1],
  0x2cb: ['dscountspecies', 0, 1], 0x2dd: ['dsfindspecies', 0, 1], 0x271: ['dstablet', 0]
}

export const translateLegends: Translate = ({ c, a, v, push, stdMsg }) => {
  if (stdMsg) return null // HeartGold : ses commandes ne sont pas celles-ci
  const simple = SIMPLE[c.cmd]
  if (simple) return push([simple[0], ...simple.slice(1).map((i) => v(i as number))] as IrInstr)
  if (c.cmd === 0x21c) return push(['dsroamfree', a[0]])
  if (c.cmd === 0x272) return push(['dstabletname', a[0]])
  if (c.cmd === 0x318) return push(['dswild', v(0), v(1), 1]) // rencontre « du destin »
  // « partie terminée » lu comme un drapeau : il est remis à jour avant d'être lu
  if (c.cmd === 0x20 && a[0] === GAME_CLEAR_FLAG) return push(['dsgameclear'], ['checkflag', sinnohFlag(a[0])])
  // « déjà venue aujourd'hui » (créature du poste de télévision) : effacé le lendemain
  if (c.cmd === 0x20 && a[0] === DAILY_FLAG) return push(['dsdaily', sinnohFlag(a[0])], ['checkflag', sinnohFlag(a[0])])
  return null
}
