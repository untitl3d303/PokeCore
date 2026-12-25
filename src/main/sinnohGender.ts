// Sinnoh et Johto, nouvelle partie sans discours : apparence et pronom demandés en jeu, puis retenus dans la partie.
import { readGen4Items } from './nds/gen4/gen4Items'
import { ARCHIVES } from './nds/gen4/gen4Maps'
import { readGen4Text } from './nds/gen4/gen4Text'
import { hgssFriendName } from './nds/hgss/hgssFriendDemo'
import { isHgss } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { setSinnohGender } from './saveStore'
import { platinumRom } from './sinnohData'

/** Noms des deux héros lus dans la ROM (garçon, fille) : ce que proposent les choix d'apparence. */
export function heroNames(rom: NdsRom): [string, string] | null {
  if (isHgss(rom)) {
    const names: [string, string] = [hgssFriendName(rom, true), hgssFriendName(rom, false)]
    return names[0] && names[1] ? names : null
  }
  const bank = readGen4Items(rom).banks.counterpart
  const t = bank < 0 ? [] : readGen4Text(rom.narc(ARCHIVES.text)[bank])
  return t[0] && t[1] ? [t[0], t[1]] : null
}

/** Sans choix : les noms à proposer ; avec : retenu. */
export async function sinnohGender(pick?: 0 | 1, pronoun?: 0 | 1): Promise<[string, string] | null> {
  if (pick !== undefined) {
    await setSinnohGender(pick, pronoun)
    return null
  }
  const rom = await platinumRom()
  try {
    return rom ? heroNames(rom) : null
  } catch {
    return null
  }
}
