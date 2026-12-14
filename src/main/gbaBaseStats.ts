import type { GrowthData } from '@shared/growth'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { byNational } from '@shared/dexOrder'

const ENTRY = 28 // taille d'une entrée de la table des stats de base
const SPECIES_COUNT = 412

// Pour trouver la table sans adresse codée en dur, on cherche la suite d'octets de trois espèces
// connues (stats de base, types) à 28 octets d'écart : Bulbizarre (1), Salamèche (4), Pikachu (25).
// Ces stats de Gen 3 sont les mêmes dans toutes les ROM Gen 3 ; les valeurs lues ensuite
// (taux de capture, XP donnée, courbe) sont celles de la ROM.
const SIGNATURES: { species: number; bytes: number[] }[] = [
  { species: 1, bytes: [45, 49, 49, 45, 65, 65, 12, 3] },
  { species: 4, bytes: [39, 52, 43, 65, 60, 50, 10, 10] },
  { species: 25, bytes: [35, 55, 30, 90, 50, 40, 13, 13] }
]

function matches(r: Reader, entry: number, bytes: number[]): boolean {
  return bytes.every((b, i) => r.u8(entry + i) === b)
}

export function findBaseStatsTable(r: Reader): number | null {
  for (let o = ENTRY; o + ENTRY * 26 <= r.rom.length; o += 4) {
    const start = o - ENTRY // l'entrée 0 (aucune espèce) précède Bulbizarre
    if (SIGNATURES.every((s) => matches(r, start + s.species * ENTRY, s.bytes))) return start
  }
  return null
}

// Taux de capture, XP donnée et courbe de croissance de chaque espèce (indexés par numéro d'espèce du jeu).
export function extractGrowth(r: Reader): GrowthData | null {
  const start = findBaseStatsTable(r)
  if (start === null) return null
  const data: GrowthData = { catchRate: [], expYield: [], growthRate: [], eggGroups: [], eggCycles: [], fleeRate: [] }
  for (let s = 0; s < SPECIES_COUNT; s++) {
    const o = start + s * ENTRY
    if (o + ENTRY > r.rom.length) break
    data.catchRate.push(r.u8(o + 8))
    data.expYield.push(r.u8(o + 9))
    data.growthRate.push(r.u8(o + 19))
    data.eggCycles?.push(r.u8(o + 17)) // cycles d'éclosion (octet 17), groupes d'oeufs (octets 20 et 21)
    data.eggGroups?.push([r.u8(o + 20), r.u8(o + 21)])
    data.fleeRate?.push(r.u8(o + 24)) // fuite Safari (lue par 0x8012546)
  }
  // rangées par numéro national, comme le reste du jeu
  const order = findDexOrder(r)
  return {
    catchRate: byNational(order, data.catchRate),
    expYield: byNational(order, data.expYield),
    growthRate: byNational(order, data.growthRate),
    eggGroups: byNational(order, data.eggGroups ?? []),
    eggCycles: byNational(order, data.eggCycles ?? []),
    fleeRate: byNational(order, data.fleeRate ?? [])
  }
}
