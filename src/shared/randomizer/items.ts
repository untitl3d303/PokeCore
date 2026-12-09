// Objets pour le Random : numéros d'objets du jeu (gen 3), noms vérifiés sur la ROM FR (step 363).

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i)

// Objets ordinaires (ni objets rares/clés, ni CS, ni emplacements vides « ???????? »).
export const NORMAL_ITEMS: number[] = [
  ...range(1, 51), // balles, soins, flûtes, tessons
  ...range(63, 71), // vitamines, Super Bonbon, PP Plus/Max
  ...range(73, 81), // objets X, poupée
  ...range(83, 86), // Repousses, Corde Sortie
  ...range(93, 98), // pierres d'évolution
  103, 104, ...range(106, 111), // champignons, perles, pépite...
  ...range(121, 174), // lettres, baies (sans la Baie Enigma, objet d'événement)
  ...range(179, 225), // objets tenus
  ...range(254, 258), // foulards
  ...range(289, 338) // CT
]
export const TMS = range(289, 338)
// Objets clés et CS (Carte Magn., Clé Secrète, Dent d'Or, CS07…) : JAMAIS déplacés, vendus ni créés par le Random,
// quel que soit le mode : sinon l'histoire pourrait devenir impossible à finir.
export const KEY_ITEMS = new Set([...range(259, 288), ...range(339, 376)])
export const BERRIES = range(133, 174)
export const HELD_ITEMS = [...BERRIES, ...range(179, 225)]
export const EVO_ITEMS = [...range(93, 98), 187, 199, 201, 218] // pierres + Roche Royale, Peau Métal, Écailledraco, Améliorator
export const X_ITEMS = range(73, 79)

// « Inutiles » : lettres, foulards, tessons, flûtes, sels/coquillages, Écaillecœur, Lava Cookie, Queue Skitty, objets tenus sans effet en combat.
export const BAD_ITEMS = new Set([...range(121, 132), ...range(254, 258), ...range(48, 51), ...range(39, 43), 46, 47, 111, 38, 80, 81, 5, 184, 190, 194, 195])
// « Trop forts » : Master Ball, Super Bonbon, PP Plus/Max, Œuf Chance, Restes, Cendresacrée.
export const OVERPOWERED_ITEMS = new Set([1, 68, 69, 71, 197, 200, 45])

export function itemPool(opts: { banBad?: boolean; banOverpowered?: boolean; only?: number[]; exclude?: Set<number> }): number[] {
  const base = opts.only ?? NORMAL_ITEMS
  return base.filter((i) => !KEY_ITEMS.has(i) && !(opts.banBad && BAD_ITEMS.has(i)) && !(opts.banOverpowered && OVERPOWERED_ITEMS.has(i)) && !opts.exclude?.has(i))
}
