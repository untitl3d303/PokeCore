// Numéros d'objets d'Unys. La ROM Blanc 2 numérote ses objets 1 à 638 ; le Sac garde les numéros GBA et ceux de
// Sinnoh (shared/sinnohItems). Un objet de même nom qu'en 4e génération reprend son numéro du Sac ; les autres
// (nouveaux, lettres et modules différents, toutes les CT et CS dont les attaques changent) valent 0x2000 + numéro.
// Tranches trouvées en comparant les noms des ROM Platine, HeartGold et Blanche 2 (test unysItems).
import { itemFromDs, itemToDs } from './sinnohItems'

export const UNYS_ITEM_BASE = 0x2000
export const UNYS_ITEM_COUNT = 639 // numéros 0 à 638

// [premier, dernier] numéros de la ROM communs avec la 4e génération
const SHARED: [number, number][] = [
  [1, 112],
  [135, 136],
  [149, 327],
  [428, 536]
]
// Deux Noigrumes (bleu et jaune) échangent leur numéro entre HeartGold et la 5e génération.
const SWAPPED: Record<number, number> = { 486: 487, 487: 486 }

const sameAsDs = (n: number): boolean => SHARED.some(([a, b]) => n >= a && n <= b)

/** Numéro du Sac d'un objet de la ROM Blanc 2 (0 = aucun). */
export function itemFromUnys(n: number): number {
  if (!Number.isInteger(n) || n <= 0 || n >= UNYS_ITEM_COUNT) return 0
  return sameAsDs(n) ? itemFromDs(SWAPPED[n] ?? n) : UNYS_ITEM_BASE + n
}

/** Objet qui n'existe (tel quel) qu'à Unys : nom, prix, icône lus dans la ROM Blanc 2. */
export const isUnysItem = (id: number): boolean => id > UNYS_ITEM_BASE && id < UNYS_ITEM_BASE + UNYS_ITEM_COUNT

/** Numéro dans la ROM Blanc 2 d'un objet du Sac ; 0 si la 5e génération ne l'a pas. */
export function itemToUnys(id: number): number {
  if (isUnysItem(id)) return id - UNYS_ITEM_BASE
  const ds = itemToDs(id)
  const n = SWAPPED[ds] ?? ds
  return n > 0 && sameAsDs(n) ? n : 0
}

// CT01 à CS06 se suivent ; CT93 à CT95 sont ajoutées à part (voir nds/gen5/gen5Items).
/** CT ou CS d'Unys. */
export const isUnysTm = (id: number): boolean => {
  const n = isUnysItem(id) ? id - UNYS_ITEM_BASE : 0
  return (n >= 328 && n <= 425) || (n >= 618 && n <= 620)
}
