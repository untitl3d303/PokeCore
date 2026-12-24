// Numéros d'objets de Sinnoh : le Sac garde les numéros GBA. Un objet qui existe aussi en 3e génération
// prend son numéro GBA ; les autres valent 0x1000 + numéro DS. Correspondance contrôlée sur les noms des ROM.

export const DS_ITEM_BASE = 0x1000
export const DS_ITEM_COUNT = 468
/** HeartGold garde les numéros de Platine et ajoute les siens à la suite (Noigrumes, {#Ball}s de Fargas...). */
export const DS_ITEM_END = 537

// [premier numéro DS, premier numéro GBA, nombre d'objets qui se suivent]
const SHARED: [number, number, number][] = [
  [1, 1, 12], // {#Ball}
  [17, 13, 26], // soins
  [43, 44, 2],
  [45, 63, 9], // vitamines
  [55, 73, 7], // objets de combat
  [63, 80, 2],
  [65, 39, 5], // flûtes
  [70, 46, 6],
  [76, 83, 4],
  [80, 93, 6], // pierres
  [86, 103, 2],
  [88, 106, 6],
  [99, 286, 2], // fossiles
  [101, 357, 2],
  [103, 354, 1],
  [149, 133, 35], // baies
  [201, 168, 8],
  [213, 179, 47], // objets tenus
  [260, 254, 5], // foulards
  [328, 289, 50], // CT01 à CT50 (mêmes attaques)
  [443, 362, 1], // Cherche VS
  [445, 262, 3], // cannes
  [420, 339, 4], // CS01 à CS04
  [425, 344, 2], // CS06, CS07 (CS05 et CS08 changent d'attaque)
  [442, 361, 2],
  [444, 260, 1],
  [445, 262, 3], // cannes
  [450, 360, 1], // bicyclette
  [456, 265, 2]
]

const toGba = new Map<number, number>()
const toDs = new Map<number, number>()
for (const [ds, gba, count] of SHARED)
  for (let i = 0; i < count; i++) {
    toGba.set(ds + i, gba + i)
    toDs.set(gba + i, ds + i)
  }

/** Numéro du Sac d'un objet Platine (0 = aucun). */
export function itemFromDs(n: number): number {
  if (!Number.isInteger(n) || n <= 0 || n >= DS_ITEM_END) return 0
  return toGba.get(n) ?? DS_ITEM_BASE + n
}

/** Numéro Platine d'un objet du Sac ; 0 si l'objet n'existe pas en 4e génération. */
export function itemToDs(id: number): number {
  if (id > DS_ITEM_BASE && id < DS_ITEM_BASE + DS_ITEM_END) return id - DS_ITEM_BASE
  return toDs.get(id) ?? 0
}

/** Objet qui n'existe qu'en 4e génération (nom, prix, icône lus dans la ROM DS). */
export const isDsItem = (id: number): boolean => id > DS_ITEM_BASE && id < DS_ITEM_BASE + DS_ITEM_END

// Poche DS (0 objets, 1 soins, 2 balls, 3 CT/CS, 4 baies, 5 lettres, 6 combat, 7 rares), par tranches de numéros.
const POCKET_RANGES: [number, number, number][] = [
  [1, 16, 2], [17, 54, 1], [55, 64, 6], [137, 148, 5], [149, 212, 4], [328, 427, 3], [428, 467, 7],
  [468, 484, 7], [492, 500, 2], [501, 504, 7], [532, 536, 7] // HeartGold
]

export const dsPocketOf = (n: number): number => POCKET_RANGES.find(([a, b]) => n >= a && n <= b)?.[2] ?? 0
