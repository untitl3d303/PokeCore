// HeartGold, dresseurs ordinaires (effets 6 à 11) et combats à part (37, 38) : les mêmes mises en scène qu'à Sinnoh,
// réglages identiques ; seul change ce qui les choisit (le jour et la nuit au lieu de la force de l'adversaire).
import { double, frontier } from '../special'
import type { Film } from '../tasks'
import { trainerCaveHigh, trainerCaveLow, trainerGrassHigh, trainerGrassLow, trainerWaterHigh, trainerWaterLow } from '../trainer'
import type { Scene } from '../types'

/** `columns` : ordre des carrés noirs de la grotte, lu dans la ROM. */
export function trainerHg(s: Scene, effect: number, columns: number[]): Film {
  switch (effect) {
    case 6: return trainerGrassHigh(s) // herbe, jour
    case 7: return trainerGrassLow(s) // herbe, nuit
    case 8: return trainerWaterHigh(s) // eau, jour
    case 9: return trainerWaterLow(s) // eau, nuit
    case 10: return trainerCaveHigh(s, columns) // grotte, jour
    case 11: return trainerCaveLow(s) // grotte, nuit
    case 37: return frontier(s)
    default: return double(s)
  }
}
