import type { Reader } from './gbaMaps'
import { NATIONAL_COUNT } from '@shared/dexOrder'

// Numéro d'espèce interne du jeu -> numéro national (Dex national, celui de Showdown).
// Gen 3 : internes 1-251 = nationaux 1-251 ; 252-276 = 25 places vides (anciens Zarbi, nationaux « 387-411 ») ;
// 277-411 = Hoenn, dans l'ordre du dex de Hoenn (Arcko = 277 -> national 252).
// La table de la ROM (u16, indice = interne - 1) est retrouvée par sa structure : 1, 2, ... 251, puis 387, 388...
// Les places vides valent 0 dans le résultat. Même table dans Rouge Feu, Vert Feuille et Émeraude.
export const INTERNAL_COUNT = 412 // 0 (aucune) + 411 numéros internes

export function findDexOrder(r: Reader): number[] | null {
  const key = Buffer.from([1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 0])
  for (let at = r.rom.indexOf(key); at >= 0; at = r.rom.indexOf(key, at + 1)) {
    if (at & 1 || at + (INTERNAL_COUNT - 1) * 2 > r.rom.length) continue
    let ok = true
    for (let i = 0; i < 251 && ok; i++) ok = r.u16(at + i * 2) === i + 1
    for (let i = 0; i < 25 && ok; i++) ok = r.u16(at + (251 + i) * 2) === 387 + i
    if (!ok) continue
    const order = [0]
    const seen = new Set<number>()
    for (let s = 1; s < INTERNAL_COUNT; s++) {
      const n = r.u16(at + (s - 1) * 2)
      if (s >= 277) {
        if (n < 252 || n > NATIONAL_COUNT || seen.has(n)) ok = false
        seen.add(n)
      }
      order.push(n <= NATIONAL_COUNT ? n : 0)
    }
    if (ok && seen.size === NATIONAL_COUNT - 251) return order
  }
  return null
}

// Dex de Hoenn (dex régional d'Émeraude) : numéros nationaux dans l'ordre du dex de Hoenn (202 espèces).
// Table de la ROM espèce interne -> n° de Hoenn (u16, indice = interne - 1), retrouvée par sa structure : Arcko, Massko,
// Jungko (internes 277-279) = 1, 2, 3 et 411 valeurs toutes différentes entre 1 et 411 ; les n° 1 à 202 forment le dex.
// Trouvée une seule fois dans Émeraude FR/USA et Rouge Feu FR (Bulbizarre = 203).
export const HOENN_DEX_COUNT = 202
export function findHoennDex(r: Reader, order: number[] | null = findDexOrder(r)): number[] | null {
  if (!order) return null
  const n = INTERNAL_COUNT - 1
  for (let o = 0; o + n * 2 <= r.rom.length; o += 2) {
    if (r.u16(o + 276 * 2) !== 1 || r.u16(o + 277 * 2) !== 2 || r.u16(o + 278 * 2) !== 3) continue
    const seen = new Set<number>()
    let ok = true
    for (let i = 0; i < n && ok; i++) {
      const v = r.u16(o + i * 2)
      ok = v >= 1 && v <= n && !seen.has(v)
      seen.add(v)
    }
    if (!ok) continue
    const dex: number[] = []
    for (let i = 0; i < n; i++) {
      const h = r.u16(o + i * 2)
      if (h <= HOENN_DEX_COUNT) dex[h - 1] = order[i + 1]
    }
    if (dex.length === HOENN_DEX_COUNT && dex.every((x) => x > 0)) return dex
  }
  return null
}
