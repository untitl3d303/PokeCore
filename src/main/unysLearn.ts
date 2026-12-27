// À Unys, les attaques apprises par niveau sont celles de la ROM Blanc 2 (le simulateur diffère sur près de la moitié
// des espèces). CT/CS et oeufs concordent (vérifié sur la ROM) ; les maîtres gardent la liste du simulateur.
import { gameDex, setUnysLearnsets, type Learnset } from './gameData'
import { readNdsLearnsets, NDS_SPECIES_COUNT, type NdsLearnMove } from './nds/ndsSpecies'
import type { NdsRom } from './nds/ndsRom'
import { isUnys } from './sinnohPlay'
import { unysRom } from './unysData'

const cache = new WeakMap<NdsRom, NdsLearnMove[][]>()
let ids: Map<number, string> | null = null

const moveId = (num: number): string | undefined => {
  if (!ids) {
    ids = new Map()
    for (const m of gameDex.moves.all()) if (!ids.has(m.num)) ids.set(m.num, m.id)
  }
  return ids.get(num)
}

/** Apprentissages de l'espèce `num` : ceux du simulateur (`base`), niveaux remplacés par ceux de la ROM. */
export function unysLearnsetFromRom(rom: NdsRom, num: number, base: Learnset): Learnset {
  let level = cache.get(rom)
  if (!level) cache.set(rom, (level = readNdsLearnsets(rom)))
  const out: Learnset = {}
  for (const [move, sources] of Object.entries(base)) {
    const others = sources.filter((s) => !s.startsWith('5L'))
    if (others.length) out[move] = others
  }
  for (const l of level[num] ?? []) {
    const id = moveId(l.move)
    if (id) (out[id] ??= []).push(`5L${l.level}`)
  }
  return out
}

/** null hors d'Unys, pour une forme (table à part) ou sans ROM : l'appelant garde sa liste. */
export async function unysLearnset(species: string): Promise<Learnset | null> {
  if (!isUnys()) return null
  const sp = gameDex.species.get(species)
  if (!sp.exists || sp.forme || sp.num < 1 || sp.num >= NDS_SPECIES_COUNT) return null
  try {
    const rom = await unysRom()
    if (!rom) return null
    return unysLearnsetFromRom(rom, sp.num, ((await gameDex.learnsets.get(species)).learnset ?? {}) as Learnset)
  } catch (e) {
    console.error('ROM Blanc 2, apprentissages :', e)
    return null
  }
}
setUnysLearnsets(unysLearnset)
