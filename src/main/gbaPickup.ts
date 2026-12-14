// Table du talent Ramassage (Pickup) : lignes { objet u16, chance cumulée u16 } qui montent jusqu'à 99,
// puis une dernière ligne (chance 1 = le reste). Trouvée par sa structure (FR : 0x24AC98, 16 lignes).
import type { Reader } from './gbaMaps'
import type { PickupEntry } from '@shared/randomizer/itemsRandom'
export type { PickupEntry }

const validItem = (n: number): boolean => n >= 1 && n <= 376

export function findPickupTable(r: Reader): PickupEntry[] | null {
  return findCumulTable(r) ?? findEmeraldPickup(r)
}

// Émeraude : objets selon le niveau. Seuils 30, 40, 50, 60, 70, 80, 90, 94, 98 (octets, uniques dans la ROM),
// juste après les 18 objets courants et les 11 objets rares (u16). Tranche b (niveaux 10b+1 à 10b+10) :
// objet courant b+j pour le seuil j ; 98 -> rare b+1, 99 -> rare b.
const EM_THRESHOLDS = [30, 40, 50, 60, 70, 80, 90, 94, 98]
function findEmeraldPickup(r: Reader): PickupEntry[] | null {
  const at = r.rom.indexOf(Buffer.from(EM_THRESHOLDS))
  const rare = at - 11 * 2
  const common = rare - 18 * 2
  if (at < 0 || common < 0) return null
  const items = [...Array(18)].map((_, k) => r.u16(common + k * 2))
  const rares = [...Array(11)].map((_, k) => r.u16(rare + k * 2))
  if (![...items, ...rares].every(validItem)) return null
  const out: PickupEntry[] = []
  for (let band = 0; band < 10; band++) {
    let before = 0
    EM_THRESHOLDS.forEach((t, j) => {
      out.push({ item: items[band + j], chance: t - before, band })
      before = t
    })
    out.push({ item: rares[band + 1], chance: 1, band }, { item: rares[band], chance: 1, band })
  }
  return out
}

function findCumulTable(r: Reader): PickupEntry[] | null {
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
