// Régions DS, nouvelle partie sans discours : apparence et pronom demandés en jeu, puis retenus dans la partie.
import { readGen4Items } from './nds/gen4/gen4Items'
import { ARCHIVES } from './nds/gen4/gen4Maps'
import { readGen4Text } from './nds/gen4/gen4Text'
import { hgssFriendName } from './nds/hgss/hgssFriendDemo'
import { isHgss } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { loadSave, setSinnohGender } from './saveStore'
import { platinumRom } from './sinnohData'
import { isUnys } from './sinnohPlay'
import { unysRom } from './unysData'
import { unysIntroTexts } from './unysIntroData'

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

/** Sans choix : les noms à proposer (Unys : les textes du début, en JSON) ; avec : retenu. */
export async function sinnohGender(pick?: 0 | 1, pronoun?: 0 | 1, playerName?: string): Promise<[string, string] | string | null> {
  if (pick !== undefined) {
    await setSinnohGender(pick, pronoun, playerName)
    return null
  }
  if (isUnys()) { // Blanc 2 : les textes du début (renderer game/unysIntro) ; sans eux, le choix s'affiche seul
    const rom = await unysRom()
    const save = await loadSave()
    return rom ? JSON.stringify(unysIntroTexts(rom, save.trainerName, save.intro?.rivalName ?? '')) : null
  }
  const rom = await platinumRom()
  try {
    return rom ? heroNames(rom) : null
  } catch {
    return null
  }
}
