// Boutiques de HeartGold, retrouvées dans le code principal par la forme de leurs tables.
import { DS_ITEM_END, itemFromDs } from '../../../shared/sinnohItems'
import type { Gen4Items } from '../gen4/gen4Items'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'

const isItem = (v: number): boolean => v > 0 && v < DS_ITEM_END

/** Boutique commune : paires (objet, rang de badges 1 à 6) ; la première est la {#Ball} simple, au rang 1. */
function findMart(a: Buffer): Gen4Items['mart'] {
  const head = Buffer.alloc(8)
  ;[4, 1, 3, 3].forEach((v, i) => head.writeUInt16LE(v, i * 2))
  const at = a.indexOf(head)
  if (at < 0) throw new Error('boutique commune introuvable')
  const out: Gen4Items['mart'] = []
  for (let o = at; o + 4 <= a.length; o += 4) {
    const item = a.readUInt16LE(o)
    const badges = a.readUInt16LE(o + 2)
    if (!isItem(item) || badges < 1 || badges > 6) break
    out.push({ item: itemFromDs(item), badges })
  }
  return out
}

/** Boutiques spéciales : suite de pointeurs vers des listes finies par 0xFFFF ; la première a deux articles, dont le n° 14. */
function findSpecialties(a: Buffer, base: number): number[][] {
  const list = (at: number): number[] | null => {
    let o = a.readUInt32LE(at) - base
    if (o < 0 || o >= a.length || o % 2) return null
    const out: number[] = []
    for (; o + 2 <= a.length && out.length < 40; o += 2) {
      const v = a.readUInt16LE(o)
      if (v === 0xffff) return out.length ? out : null
      if (!isItem(v)) return null
      out.push(v)
    }
    return null
  }
  for (let o = 0; o + 4 <= a.length; o += 4) {
    const first = list(o)
    if (!first || first.length !== 2 || first[1] !== 14) continue
    const out: number[][] = []
    for (let p = o; p + 4 <= a.length; p += 4) {
      const l = list(p)
      if (!l) break
      out.push(l.map(itemFromDs))
    }
    if (out.length >= 20) return out
  }
  throw new Error('boutiques spéciales introuvables')
}

/** `a` : code principal décompressé ; `base` : son adresse en mémoire. */
export const readHgssShops = (a: Buffer, base: number): Pick<Gen4Items, 'mart' | 'specialties'> => ({
  mart: findMart(a),
  specialties: findSpecialties(a, base)
})

/** Fossiles : (objet, numéro national), dans un des modules ; Vieil Ambre puis Ptéra ouvre la liste. */
export function readHgssFossils(rom: NdsRom): Gen4Items['fossils'] {
  const head = Buffer.alloc(8)
  ;[103, 142, 101, 138].forEach((v, i) => head.writeUInt16LE(v, i * 2))
  for (let k = 0; k < overlayCount(rom); k++) {
    const b = readOverlay(rom, k)
    const at = b.indexOf(head)
    if (at >= 0) return Array.from({ length: 7 }, (_, i) => [b.readUInt16LE(at + i * 4), b.readUInt16LE(at + i * 4 + 2)])
  }
  throw new Error('table des fossiles introuvable')
}
