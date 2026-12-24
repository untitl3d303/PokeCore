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

/** Les deux monstres de la démonstration du jeu : celui de l'ami et le sauvage. */
export const HGSS_DEMO = { ally: { num: 183, level: 5, move: 'tackle' }, foe: { species: 'rattata', level: 2 } }
