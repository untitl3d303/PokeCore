// Fin du jeu (specials vérifiés sur la ROM FR, mêmes numéros dans toutes les versions Rouge Feu / Vert Feuille) :
// 272 = GameClear (0x80CA55D) : pose FLAG_SYS_GAME_CLEAR (0x82C) et 0x83B, rubans, puis Panthéon et générique ;
// (drapeaux et variable : gameProfile.sysIds, propres à chaque moteur)
// 354 = GetStarterSpecies (0x80CC029) : espèce du starter d'après VAR_STARTER_MON (0x4031).
export const GAME_CLEAR_SPECIAL = 272
export const STARTER_SPECIAL = 354

export interface EndingView {
  hofSong: number | null // musique du Panthéon (ROM)
  creditsSong?: number | null // Émeraude : chanson du générique (lancée au début des pages de texte)
  credits: { title: string; names: string }[] // générique de la ROM
  starters: number[] // espèces des starters, dans l'ordre de VAR_STARTER_MON
  starterSwaps?: { from: number; to: number; fromName: string; toName: string }[] // Random : starter d'origine -> tiré (image et nom au labo)
  player: string
  images?: string[] // Sinnoh : vues montrées derrière le générique
}

export type StarterSwap = NonNullable<EndingView['starterSwaps']>[number]

// Random : espèce montrée (showmonpic) -> starter tiré
export function swapStarterSpecies(species: number, swaps: StarterSwap[]): number {
  return swaps.find((s) => s.from === species)?.to ?? species
}

// Random : noms des starters d'origine dans un texte -> noms tirés (un seul passage, pas de remplacement en chaîne)
export function swapStarterNames(text: string, swaps: StarterSwap[]): string {
  const list = swaps.filter((s) => s.fromName && s.toName)
  if (list.length === 0) return text
  // names.json : « Salameche » ; textes de la ROM : « SALAMÈCHE » -> comparaison sans casse ni accents
  const plain = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  // mot par mot (les starters d'origine ont des noms d'un seul mot)
  return text.replace(/[\p{L}\p{M}]+/gu, (m) => {
    const to = list.find((s) => plain(s.fromName) === plain(m))?.toName
    if (!to) return m
    return m === m.toUpperCase() ? to.toUpperCase() : to
  })
}

// GetStarterSpecies : au-delà de 2, la ROM prend la première case
export function starterOf(starters: number[], choice: number): number {
  return starters[choice > 2 ? 0 : choice] ?? 0
}
