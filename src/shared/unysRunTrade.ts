// Échanges avec des habitants d'Unys : l'échange, le souvenir du monstre donné et le combat où son Dresseur s'en sert.
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_TRADE, UNYS_TRADED, UNYS_TRADE_SAVE } from './unysAsk'
import { commitUnys } from './unysState'

export const unysTradeOp: SinnohOp = async (op, a, c) => {
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await c.host.story?.(name, args)) ?? 0
  switch (op) {
    case 'u_trade': // échange, place : un monstre reçu ne se reprend pas
      c.decision()
      await commitUnys(c)
      await story(UNYS_TRADE, [value(a[0]), value(a[1])])
      return true
    case 'u_tradesave': await story(UNYS_TRADE_SAVE, [value(a[0]), value(a[1])]); return true // place, rang
    case 'u_tradedfoe': await story(UNYS_TRADED, [value(a[0]), value(a[1])]); return true // rang, Dresseur
  }
  return null
}
