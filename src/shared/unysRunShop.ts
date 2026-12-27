// Boutiques d'Unys : ouvre la fenêtre commune avec les articles que la ROM vend ici.
import { SINNOH_BADGE } from './sinnohFlags'
import type { SinnohOp } from './sinnohRun/types'
import { itemFromUnys } from './unysItems'
import { TUTOR_SHOPS } from './unysRunTeach'
import { commitUnys, stopUnys } from './unysState'
import { cupVars, PWT_ASK, UNYS_PWT } from './unysPwt'
import { UNYS_CUP } from './unysRunCup'

const BY_BADGES = 255 // la boutique commune, plus fournie à chaque badge
const BADGES = 8
const [BP_TMS, BP_ITEMS] = [253, 254] // guichets en PCo

/** Articles d'une boutique (numéros du Sac) ; null : elle ne se paie pas en argent. */
export function unysMart(shop: number, badges: number, packed: number[]): number[] | null {
  const lists: number[][] = []
  for (let i = 1; i < packed.length; i += packed[i] + 1) lists.push(packed.slice(i + 1, i + 1 + packed[i]))
  const list = shop === BY_BADGES ? lists[Math.min(badges, packed[0] - 1)] : lists[packed[0] + shop]
  return list?.length ? list.map(itemFromUnys).filter((n) => n > 0) : null
}

export const unysShopOp: SinnohOp = async (op, a, c) => {
  const { vars, host, flags } = c
  switch (op) {
    case 'u_mart': { // boutique, variable, commande d'origine, listes
      const shop = a[0] >= 0x4000 ? vars[a[0]] ?? 0 : a[0]
      if (TUTOR_SHOPS.includes(shop)) return true // déjà servi (unysRunTeach)
      if (shop === BP_TMS || shop === BP_ITEMS) {
        c.decision()
        await commitUnys(c)
        await host.story?.(UNYS_PWT, [PWT_ASK.keep, ...cupVars(vars)]) // la partie a les PCo à jour
        await host.mart?.([-1 - (shop === BP_ITEMS ? 0 : 1)])
        vars[UNYS_CUP.points] = (await host.story?.(UNYS_PWT, [PWT_ASK.bp])) ?? 0 // moins la dépense
        vars[a[1]] = 1
        return true
      }
      const badges = Array.from({ length: BADGES }, (_, n) => flags.has(SINNOH_BADGE + n)).filter(Boolean).length
      const items = unysMart(shop, badges, a.slice(3))
      if (!items) return stopUnys(c, a[2])
      c.decision()
      await commitUnys(c) // l'argent et les objets du script d'abord
      await host.mart?.(items)
      vars[a[1]] = 1 // la vendeuse demande s'il faut autre chose
      return true
    }
    case 'u_sell':
      c.decision()
      await commitUnys(c)
      await host.mart?.([])
      vars[a[0]] = 1
      return true
  }
  return null
}
