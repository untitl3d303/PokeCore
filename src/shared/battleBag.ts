import { BATTLE_ITEMS, ITEM_EFFECTS, PP_ITEMS } from './itemUse'

// Sac de combat rangé en quatre catégories (cadres modernes) : soins PV / PP, Balls, soins de statut, objets de combat.
export type BagCategory = 'hp' | 'balls' | 'status' | 'battle'
export const BAG_CATEGORIES: BagCategory[] = ['hp', 'balls', 'status', 'battle']
export const BAG_PAGE = 6 // objets par page

// Un objet qui soigne les PV et les statuts (Guérison) est dans les deux catégories.
export function bagCategories(num: number): BagCategory[] {
  const e = ITEM_EFFECTS[num]
  const out: BagCategory[] = []
  if (e?.heal || e?.revive || num in PP_ITEMS) out.push('hp')
  const kind = BATTLE_ITEMS[num]
  if (e?.cure || (kind && 'volatile' in kind)) out.push('status')
  if (kind && !('volatile' in kind)) out.push('battle')
  return out
}

export const bagPages = (count: number): number => Math.max(1, Math.ceil(count / BAG_PAGE))

// Page d'objets : 3 colonnes de 2 cases, puis une colonne « page » (en haut) et « retour » (en bas).
// Cases 0 à count-1 = objets, count = page, count + 1 = retour.
export function moveBagCursor(cur: number, dir: 'up' | 'down' | 'left' | 'right', count: number): number {
  const page = count
  const back = count + 1
  const lastOf = (row: number): number => Math.min(row * 3 + 2, count - 1)
  if (cur >= count) {
    if (dir === 'up') return page
    if (dir === 'down') return back
    if (dir === 'right' || count === 0) return cur
    return cur === page ? lastOf(0) : count > 3 ? lastOf(1) : lastOf(0)
  }
  const row = cur < 3 ? 0 : 1
  if (dir === 'left') return cur % 3 ? cur - 1 : cur
  if (dir === 'right') return cur < lastOf(row) ? cur + 1 : row ? back : page
  if (dir === 'up') return row ? cur - 3 : cur
  if (row) return cur
  return count > 3 ? Math.min(cur + 3, count - 1) : cur
}
