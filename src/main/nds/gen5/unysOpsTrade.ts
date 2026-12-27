// Commandes d'échange des scripts d'Unys (148, 288, 436, 437, 704) -> opérations de shared/unysRunTrade.
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK } from '../../../shared/unysAsk'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Cmd } from './gen5Scripts'
import { val, type Family, type Flow, type OpContext } from './unysOpKit'

export const TRADE_DONE = new Set([148, 288, 436, 437, 704])

export const unysTradeOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  switch (c.id) {
    // combat contre le nouveau Dresseur : dresseur, second, drapeaux, rang du monstre donné
    case 148: return push(['u_tradedfoe', val(a[3]), val(a[0])], ['u_battle', val(a[0]), val(a[1]), val(a[2])])
    case 288: return push(['u_tradesave', val(a[0]), val(a[1])])
    case 436: return push(['u_trade', val(a[0]), val(a[1])])
    case 437: return push(['u_ask', unysVar(a[0]), ASK.tradeCheck, val(a[1]), val(a[2])])
    case 704: return push(['u_ask', unysVar(a[0]), ASK.tradeSpecies, val(a[1])])
  }
  return null
}
