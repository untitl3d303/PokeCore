// Cinématique des Colonnes Lances : les modèles 3D et leurs animations, tels quels, pour la fenêtre (rien n'est gardé).
import type { SpearData } from '../../../shared/spearDemo'
import type { NdsRom } from '../ndsRom'

const ARCHIVE = 'arc/demo_tengan_gra.narc'
const KINDS = ['BMD0', 'BCA0', 'BTA0', 'BTP0', 'BMA0', 'BVA0']

export function spearDemoData(rom: NdsRom, girl: boolean): SpearData {
  const files: SpearData['files'] = {}
  rom.narc(ARCHIVE).forEach((f, i) => {
    if (KINDS.includes(f.toString('latin1', 0, 4))) files[i] = new Uint8Array(f) // copie : l'archive entière ne part pas
  })
  return { files, girl }
}
