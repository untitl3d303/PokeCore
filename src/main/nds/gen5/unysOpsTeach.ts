// Commandes des maîtres des capacités (265, 267, 465 à 470), des acheteurs d'objets (334, 507, 508, 566, 567), des
// monstres offerts avec leurs détails (270, 746) et de quelques questions sur l'équipe.
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK } from '../../../shared/unysAsk'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Cmd } from './gen5Scripts'
import { isVar, TABLE, val, type Family, type Flow, type OpContext } from './unysOpKit'

export const TEACH_DONE = new Set([121, 265, 267, 270, 283, 465, 466, 467, 468, 469, 470, 507, 508, 547, 549, 566, 567, 665, 691, 724, 746])
const SHOW = 1 // le Sac s'ouvre pour montrer un objet
const PLAIN = 2 // talent : un des deux ordinaires

export const unysTeachOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const at = (i: number): number => unysVar(a[i])
  const ask = (to: number, ...q: number[]): IrInstr => ['u_ask', to, ...q]
  const wanted = (group: number): number[] => (isVar(group) ? [] : x.extra.collector(group))
  switch (c.id) {
    case 265: return push(['u_replace', at(0), at(1), val(a[2]), val(a[3])])
    case 267: return push(['u_learn', val(a[0]), val(a[1]), val(a[2])])
    case 465: return push(ask(at(1), ASK.tutor, val(a[0])))
    case 466: return push(ask(at(2), ASK.tutorMon, val(a[0]), val(a[1])))
    case 467: return push(ask(at(2), ASK.tutorMove, val(a[0]), val(a[1])))
    case 468: return push(['u_pick', at(1), at(2)])
    case 469: return push(ask(at(0), ASK.forgotten, val(a[1])))
    case 470: return push(['u_remind', at(0), val(a[1])])
    case 547: return push(ask(at(0), ASK.hiddenPower, val(a[1])))
    case 283: return push(ask(at(0), ASK.type, val(a[2]), 0), ask(at(1), ASK.type, val(a[2]), 1))
    case 724: return push(ask(at(0), ASK.machines))
    case 549: return push(ask(at(0), ASK.anyMachine))
    case 691: return push(['setvar', at(1), 0]) // souvenirs d'une autre version : aucun
    case 665: return push(['u_text', a[0], x.name(TABLE.abilities, null), val(a[1])])
    // la forme (saison) n'est pas encore gardée par nos monstres
    case 270: return a.slice(1).some(isVar) ? 'stop' : push(['u_gift', at(0), a[1], a[3], a[4], a[5], 0, a[7]])
    case 746: return a.slice(1).some(isVar) ? 'stop' : push(['u_gift', at(0), a[1], a[2], Math.min(a[4], PLAIN), a[5], a[3] + 1, 0, 1]) // 1 : monstre de N, Dresseur d'origine
    case 121: return isVar(a[1]) ? 'stop' : push(['u_userparam', at(2), val(a[0]), ...x.extra.params(a[1])])
    // acheteurs
    case 334: return a[0] === SHOW ? push(['u_bagpick', at(1), at(2)]) : null
    case 507: {
      const list = wanted(a[0])
      return list.length ? push(['u_wants', at(1), ...list.filter((_, i) => i % 2 === 0)]) : 'stop'
    }
    case 508: return isVar(a[1]) ? 'stop' : push(['u_price', at(2), val(a[0]), ...wanted(a[1])])
    case 566: return isVar(a[1]) ? 'stop' : push(['u_pricetext', a[2], val(a[0]), ...wanted(a[1])])
    case 567: return isVar(a[1]) ? 'stop' : push(['u_sellto', val(a[0]), ...wanted(a[1])])
  }
  return null
}
