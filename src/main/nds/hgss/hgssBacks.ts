// HeartGold : vues de dos des dresseurs. Les classes et le rang des images diffèrent de Platine.
// 0 héros, 1 héroïne, 2 rival, 3 Maître des Dragons en partenaire, puis les partenaires de Sinnoh.

const RIVAL = 23
const DRAGON_ALLY = 123
const SINNOH_ALLY_FIRST = 90 // cinq classes à la suite, images 4 à 8

export function hgssBackIndex(classe: number, female = false): number {
  if (classe === 0 || classe === 1) return classe
  if (classe === RIVAL) return 2
  if (classe === DRAGON_ALLY) return 3
  if (classe >= SINNOH_ALLY_FIRST && classe < SINNOH_ALLY_FIRST + 5) return 4 + classe - SINNOH_ALLY_FIRST
  return female ? 1 : 0
}
