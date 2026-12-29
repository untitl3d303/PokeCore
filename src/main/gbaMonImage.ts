// Images de combat d'un monstre d'une ROM GBA, prises dans son cache.
import type { BattleSprites } from '@shared/battle'
import type { MonCoords } from '@shared/battleUi'
import type { MonLook } from '@shared/monLook'
import { EGG_DEX } from '@shared/team'
import { formSuffix } from '@shared/unown'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { emeraldMonAnim } from './gbaMonAnim'

const png = async (path: string): Promise<string | null> => {
  try {
    return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  } catch {
    return null
  }
}

/** `dir` : cache de la ROM ; `romPath` : la ROM (animations d'Émeraude). */
export async function gbaBattleSprites(dir: string, romPath: string | null, dexNum: number, shiny: boolean, look: MonLook = {}): Promise<BattleSprites> {
  if (dexNum === EGG_DEX) {
    const egg = await png(join(dir, 'egg-front.png')) // l'oeuf : même image de face et de dos
    return { front: egg, back: egg }
  }
  const form = formSuffix(dexNum, look.form) // Zarbi : une image par lettre
  const frontShiny = await png(join(dir, `mon-f-s-${dexNum}${form}.png`))
  const backShiny = await png(join(dir, `mon-b-s-${dexNum}${form}.png`))
  const frontNormal = await png(join(dir, `mon-f-${dexNum}${form}.png`))
  const backNormal = await png(join(dir, `mon-b-${dexNum}${form}.png`))
  let coords: MonCoords | null = null
  try {
    coords = JSON.parse(await readFile(join(dir, 'mon-coords.json'), 'utf-8')) as MonCoords
  } catch {
    // pas de décalages dans le cache : valeurs par défaut côté écran
  }
  const anim = await emeraldMonAnim(romPath, dexNum, Boolean(shiny), form ? look.form! : 0)
  return {
    anim,
    front: anim?.front.still ?? (shiny && frontShiny ? frontShiny : frontNormal),
    back: shiny && backShiny ? backShiny : backNormal,
    frontY: form ? coords?.unown?.front[look.form!] : coords?.front[dexNum],
    backY: form ? coords?.unown?.back[look.form!] : coords?.back[dexNum]
  }
}
