// Objets cachés de HeartGold : fiches de 8 octets (objet, quantité, portée, 0, numéro). Les fiches ne sont pas
// rangées dans l'ordre des numéros : la clé est le numéro écrit dans la fiche (script du panneau - 8000).
import { DS_ITEM_END, itemFromDs } from '../../../shared/sinnohItems'
import type { Gen4Items } from '../gen4/gen4Items'

export function readHgssHidden(a: Buffer): Gen4Items['hidden'] {
  const ok = (o: number): boolean => {
    const item = a.readUInt16LE(o)
    return item > 0 && item < DS_ITEM_END && a[o + 2] > 0 && a[o + 2] <= 10 && a[o + 3] <= 10 && a.readUInt16LE(o + 4) === 0 && a.readUInt16LE(o + 6) < 800
  }
  for (let o = 0; o + 800 <= a.length; o += 4) {
    let n = 0
    while (o + n * 8 + 8 <= a.length && ok(o + n * 8)) n++
    if (n <= 100) continue
    const out: Gen4Items['hidden'] = new Map()
    for (let p = o; p < o + n * 8; p += 8) out.set(a.readUInt16LE(p + 6), { item: itemFromDs(a.readUInt16LE(p)), qty: a[p + 2] })
    if (out.size === n) return out // un numéro par fiche
  }
  throw new Error('objets cachés introuvables')
}
