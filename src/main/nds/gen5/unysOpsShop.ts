// Boutiques des scripts d'Unys -> fenêtre d'achat et de vente commune, avec les listes de la ROM.
// Comptoirs à Points de Combat : pas encore, arrêt propre en jouant (shared/unysRunShop) ; à Tessons : shared/unysRunTeach.
import { unysVar } from '../../../shared/unysFlags'
import type { NdsRom } from '../ndsRom'
import { readGen5Shops } from './gen5Shops'
import { TABLE, type Family } from './unysOpKit'

export const SHOP_DONE = new Set([329, 334])
const SELL = 0 // ce que fait le Sac ouvert par un script

const cache = new WeakMap<NdsRom, number[]>()

/** Toutes les listes à la suite : nombre de listes de badges, puis pour chaque liste sa longueur et ses objets (ROM). */
export function shopLists(rom: NdsRom): number[] {
  let got = cache.get(rom)
  if (!got) {
    const { badge, lists } = readGen5Shops(rom)
    cache.set(rom, (got = [badge.length, ...[...badge, ...lists].flatMap((l) => [l.length, ...l])]))
  }
  return got
}

export const unysShopOps: Family = (c, x) => {
  const a = c.args
  if (c.id === 329) {
    x.push(['u_tutormart', a[0] >= 0x4000 ? unysVar(a[0]) : a[0], unysVar(a[1]), x.name(TABLE.moves, null), ...x.extra.tutors()])
    x.push(['u_mart', a[0] >= 0x4000 ? unysVar(a[0]) : a[0], unysVar(a[1]), c.id, ...x.shops()])
    return 'next'
  }
  if (c.id !== 334) return null
  if (a[0] !== SELL) return 'stop' // montrer un objet : unysOpsTeach
  x.push(['u_sell', unysVar(a[1])])
  return 'next'
}
