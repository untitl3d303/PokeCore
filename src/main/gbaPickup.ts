// Table du talent Ramassage (Pickup) : lignes { objet u16, chance cumulée u16 } qui montent jusqu'à 99,
// puis une dernière ligne (chance 1 = le reste). Trouvée par sa structure (FR : 0x24AC98, 16 lignes).
import type { Reader } from './gbaMaps'

export interface PickupEntry {
  item: number
  chance: number // en %, la somme fait 100
}

const validItem = (n: number): boolean => n >= 1 && n <= 376

export function findPickupTable(r: Reader): PickupEntry[] | null {
  const len = r.rom.length
  for (let o = 0; o + 80 < len; o += 4) {
    if (!validItem(r.u16(o)) || r.u16(o + 2) < 1 || r.u16(o + 2) > 40) continue
    const rows: { item: number; cumul: number }[] = []
    let k = o
    let prev = 0
    while (k + 4 <= len && rows.length < 32) {
      const item = r.u16(k)
      const cumul = r.u16(k + 2)
      if (!validItem(item) || cumul <= prev || cumul > 99) break
      rows.push({ item, cumul })
      prev = cumul
      k += 4
      if (cumul === 99) break
    }
    if (rows.length < 8 || prev !== 99) continue
    const lastItem = r.u16(k)
    if (!validItem(lastItem) || r.u16(k + 2) !== 1) continue
    // les objets doivent tous être différents (sinon : simple suite de nombres croissants)
    const items = [...rows.map((x) => x.item), lastItem]
    if (new Set(items).size !== items.length) continue
    let before = 0
    const out = rows.map((x) => {
      const e = { item: x.item, chance: x.cumul - before }
      before = x.cumul
      return e
    })
    out.push({ item: lastItem, chance: 1 })
    return out
  }
  return null
}
