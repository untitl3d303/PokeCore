// Random des objets : objets au sol, boutiques spéciales, talent Ramassage.
import type { RandomOptions } from './options'
import { EVO_ITEMS, itemPool, KEY_ITEMS, NORMAL_ITEMS, OVERPOWERED_ITEMS, TMS, X_ITEMS, BERRIES } from './items'
import { pickOne, rng, shuffle } from './rng'

const NORMAL = new Set(NORMAL_ITEMS)

// --- Objets au sol (Balls posées par terre ; les CS et objets rares ne bougent jamais) ---

export function mapFieldItems(o: RandomOptions, entries: [string, number][]): Map<string, number> {
  const out = new Map<string, number>()
  const mode = o.fieldItems.mode
  if (mode === 'unchanged') return out
  const list = entries.filter(([, i]) => NORMAL.has(i) && !KEY_ITEMS.has(i)).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const pool = itemPool({ banBad: o.fieldItems.banBad })
  if (mode === 'shuffle') {
    const items = shuffle(list.map(([, i]) => i), rng(o.seed, 'field-shuffle'))
    list.forEach(([k], n) => out.set(k, items[n]))
    return out
  }
  const uses = new Map<number, number>(pool.map((i) => [i, 0]))
  for (const [k] of list) {
    const r = rng(o.seed, 'field', k)
    let item: number
    if (mode === 'even') {
      const min = Math.min(...uses.values())
      item = pickOne(pool.filter((i) => uses.get(i) === min), r)
    } else item = pickOne(pool, r)
    uses.set(item, (uses.get(item) ?? 0) + 1)
    out.set(k, item)
  }
  return out
}

// --- Boutiques ---

// Une boutique « normale » (Boutique Ball Mart) vend des potions ; les autres sont spéciales
// (Centre Commercial de Céladopole, marché de l'Île 2…). Vérifié sur la ROM FR : 8 spéciales sur 22.
const POTIONS = [13, 19, 20, 21, 22]
export const isRegularShop = (items: number[]): boolean => items.some((i) => POTIONS.includes(i))
export const shopKey = (items: number[]): string => items.join(',')

export function mapShops(o: RandomOptions, shops: number[][]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  const s = o.shops
  if (s.mode === 'unchanged') return out
  const specials = [...new Map(shops.filter((x) => !isRegularShop(x)).map((x) => [shopKey(x), x])).values()].sort((a, b) => (shopKey(a) < shopKey(b) ? -1 : 1))
  const regular = new Set(shops.filter(isRegularShop).flat())
  const pool = itemPool({ banBad: s.banBad, banOverpowered: s.banOverpowered, exclude: s.banRegular ? regular : undefined })
  const r = rng(o.seed, 'shops')
  let lists: number[][]
  if (s.mode === 'shuffle') {
    const all = shuffle(specials.flat(), r)
    let n = 0
    lists = specials.map((x) => all.slice(n, (n += x.length)))
  } else {
    lists = specials.map((x) => {
      const used = new Set<number>()
      return x.map(() => {
        const free = pool.filter((i) => !used.has(i))
        const i = pickOne(free.length > 0 ? free : pool, r)
        used.add(i)
        return i
      })
    })
  }
  // Objets garantis : placés à la place d'objets non garantis, dans les plus grandes boutiques d'abord.
  const must = [...(s.guaranteeEvo ? EVO_ITEMS : []), ...(s.guaranteeX ? X_ITEMS : [])]
  const locked = new Set<string>()
  for (const item of must) {
    if (lists.some((l) => l.includes(item))) continue
    const order = lists.map((l, i) => i).sort((a, b) => lists[b].length - lists[a].length)
    for (const li of order) {
      const slot = lists[li].findIndex((x, k) => !must.includes(x) && !locked.has(`${li}:${k}`))
      if (slot < 0) continue
      lists[li][slot] = item
      locked.add(`${li}:${slot}`)
      break
    }
  }
  specials.forEach((x, i) => out.set(shopKey(x), [...new Set(lists[i])]))
  return out
}

// Prix « équilibré » d'un objet en boutique spéciale (les prix ROM de certains objets tenus sont incohérents).
export function balancedPrice(item: number, romPrice: number): number {
  if (item === 1) return 50000 // Master Ball
  if (TMS.includes(item)) return romPrice || 3000
  if (EVO_ITEMS.includes(item)) return 2100
  if (BERRIES.includes(item)) return 200
  if (item >= 179 && item <= 225) return OVERPOWERED_ITEMS.has(item) ? 10000 : 3000 // objets tenus
  if (OVERPOWERED_ITEMS.has(item)) return Math.max(romPrice, 9800)
  return romPrice > 0 ? romPrice : 1000
}

// --- Talent Ramassage ---

export interface PickupEntry {
  item: number
  chance: number
  band?: number // Émeraude : tranche de niveau (0 = niveaux 1 à 10, ..., 9 = 91 à 100) ; absent = tous niveaux
}

export function mapPickup(o: RandomOptions, table: PickupEntry[]): PickupEntry[] {
  if (o.pickup.mode === 'unchanged') return table
  const r = rng(o.seed, 'pickup')
  const used = new Set<number>()
  const pool = itemPool({ banBad: o.pickup.banBad })
  return table.map((e) => {
    const free = pool.filter((i) => !used.has(i))
    const item = pickOne(free.length > 0 ? free : pool, r)
    used.add(item)
    return { ...e, item }
  })
}

// Tirage gen 3 : 10 % par monstre au talent Ramassage sans objet tenu, puis objet selon les chances
// (Émeraude : parmi les lignes de la tranche de niveau du monstre).
export function rollPickup(all: PickupEntry[], rand: () => number, level = 1): number | null {
  const band = Math.min(9, Math.floor((Math.max(1, level) - 1) / 10))
  const table = all.some((e) => e.band !== undefined) ? all.filter((e) => e.band === band) : all
  if (table.length === 0 || rand() >= 0.1) return null
  let x = rand() * 100
  for (const e of table) {
    if (x < e.chance) return e.item
    x -= e.chance
  }
  return table[table.length - 1].item
}
