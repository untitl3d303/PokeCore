// L'ami de Johto (l'autre héros) : son nom, lu dans la ROM, et la démonstration de capture qu'il fait sur la route.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES } from '../gen4/gen4Maps'
import { readGen4Text } from '../gen4/gen4Text'

const NAME = /^\p{Lu}\p{Ll}+$/u

/** Nom de l'ami. La banque des deux noms (garçon puis fille) est la seule à tenir en deux mots. */
export function hgssFriendName(rom: NdsRom, heroGirl: boolean): string {
  for (const file of rom.narc(ARCHIVES.text)) {
    if (file.length < 4 || file.readUInt16LE(0) !== 2) continue // nombre de chaînes du fichier
    const names = readGen4Text(file)
    if (names.length === 2 && names.every((n) => NAME.test(n))) return names[heroGirl ? 0 : 1]
  }
  return ''
}

// L'ami vu par sa famille, ou l'appel de sa créature : ces phrases ne disent pas son nom.
const KIN = /petite-fille|petit-fils|grand-?daughter|grandson|MARILL/i

/** Ces deux phrases (héros, héroïne) parlent-elles de l'ami ? Son nom y change avec le héros dessiné. */
export function friendPairs(rom: NdsRom, texts: (bank: number) => string[]): (bank: number, boy: number, girl: number) => boolean {
  let names: [string, string] | null = null
  return (bank, boy, girl) => {
    names ??= [hgssFriendName(rom, false), hgssFriendName(rom, true)]
    const [a, b] = [texts(bank)[boy] ?? '', texts(bank)[girl] ?? '']
    if (names[0] && a.includes(names[0]) && b.includes(names[1])) return true
    return KIN.test(a) && KIN.test(b)
  }
}

/** Les deux monstres de la démonstration du jeu : celui de l'ami et le sauvage. */
export const HGSS_DEMO = { ally: { num: 183, level: 5, move: 'tackle' }, foe: { species: 'rattata', level: 2 } }
