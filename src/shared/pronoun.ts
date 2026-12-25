// Pronom choisi au début de l'aventure (Johto), à part du héros dessiné : 0 = il, 1 = elle.
// Le héros dessiné décide des images et de qui est l'ami (l'autre héros) ; le pronom, de la façon dont on parle du joueur.
// Sans choix (anciennes parties, autres régions), le héros dessiné décide de tout.
export type Pronoun = 0 | 1

/** Héros qui décide du monde (maison, ami). À Hoenn, une aventure commencée sans pronom a joué les scènes du garçon
 * quel que soit le héros (la question n'était pas transmise) : on les garde, sinon maison et drapeaux se contredisent. */
export const worldGender = (girl: boolean, region: string, chosen: Pronoun | null | undefined): Pronoun =>
  girl && !(region === 'hoenn' && (chosen === null || chosen === undefined)) ? 1 : 0

export const pronounOf = (host: { pronoun?: () => number; gender?: () => number }): Pronoun => ((host.pronoun ?? host.gender)?.() === 1 ? 1 : 0)

// Phrases de l'ami (ou de sa famille) : la ROM en a une version par ami, qui accorde aussi quelques mots avec le joueur.
// [passage, au masculin, au féminin] ; $1 $2 = morceaux gardés tels quels (coupures de ligne comprises).
const PLAYER_WORDS: [RegExp, string, string][] = [
  [/(?<!\p{L})(?:Il|Elle)(\s+n['’]a\s+rien\s+à\s+voir)/gu, 'Il$1', 'Elle$1'],
  [/(tu\s+es\s+enfin\s+levé)e?(?!\p{L})/giu, '$1', '$1e'],
  [/(tu\s+es\s+sûr)e?(?!\p{L})/giu, '$1', '$1e'],
  [/(tu\s+es\s+(?:déjà\s+)?allé)e?(?!\p{L})/giu, '$1', '$1e'],
  [/(tu\s+sois\s+gentil)(?:le)?(?!\p{L})/giu, '$1', '$1le'],
  [/(se\s+croisait,\s+)tou(?:s|tes)(\s+les\s+deux)/giu, '$1tous$2', '$1toutes$2'],
  [/(\sa\s+un)e?(\s+petit)e?(\s+ami)e?(?!\p{L})/gu, '$1$2$3', '$1e$2e$3e'],
  [/(juste\s+un)e?(\s+voisin)e?(?!\p{L})/gu, '$1$2', '$1e$2e']
]

/** Accorde au pronom du joueur une phrase choisie d'après l'ami. */
export const agreePlayer = (text: string, p: Pronoun): string => PLAYER_WORDS.reduce((t, [at, il, elle]) => t.replace(at, p ? elle : il), text)
