// Unys : une saison par mois réel, comme le jeu d'origine (janvier = printemps, avril = hiver, mai = printemps...).
export type UnysSeason = 0 | 1 | 2 | 3 // printemps, été, automne, hiver

export const unysSeason = (date: Date = new Date()): UnysSeason => (date.getMonth() % 4) as UnysSeason
