// Mots de Platine (écran des mots) : banques retrouvées par leur taille et leur contenu, aucun numéro en dur.
// Ordre rendu : noms des groupes, puis {#Mon}, attaques, types, talents, et les sept listes de mots.
import { EC_COUNTS } from '../../../shared/johtoPrimo'

export function easyWordBanks(banks: string[][], w: <T>(fr: T, en: T) => T): number[] | undefined {
  const [species, moves, types, abilities, ...lists] = EC_COUNTS
  const titles = banks.findIndex((t) => t.length === 14 && t[12] === '???')
  // les sept listes de mots se suivent dans l'archive : cette suite de tailles est leur signature
  const first = banks.findIndex((_, i) => lists.every((n, k) => banks[i + k]?.length === n))
  const pick = (n: number, ok: (t: string[]) => boolean): number => banks.findIndex((t) => t.length === n && ok(t))
  const upper = (s: string | undefined): boolean => !!s && s === s.toUpperCase()
  // version en capitales d'abord (celle de l'écran), sinon la version ordinaire
  const either = (n: number, at: number): number => {
    const caps = pick(n, (t) => upper(t[at]) && upper(t[at + 1]))
    return caps >= 0 ? caps : pick(n, () => true)
  }
  const found = [
    titles,
    pick(species, (t) => t[25] === 'PIKACHU'),
    either(moves, 33),
    pick(types, (t) => t[0] === w('NORMAL', 'NORMAL')),
    either(abilities, 1),
    ...lists.map((_, k) => (first < 0 ? -1 : first + k))
  ]
  return found.every((b) => b >= 0) ? found : undefined
}
