// Plants de baies de Platine côté application : la partie sur le disque et les images pour la carte.
// Propres à chaque joueur ; rien ailleurs qu'à Sinnoh.
import { BERRY_ASK, type SinnohPlantView } from '@shared/sinnohBerries'
import { berryPlantArt, berrySoilSheet, berryLooks } from './nds/gen4/gen4BerryArt'
import type { NdsRom } from './nds/ndsRom'
import { loadSave, writeSave } from './saveStore'
import { berryAction, seeBerries } from './sinnohBerryState'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'

const rom = async (): Promise<NdsRom | null> => (isSinnoh() && !isJohto() ? platinumRom() : null)

/** Histoire « berry » d'un script : [action, plant, valeur]. */
export async function sinnohBerryOp([action, patch, value]: number[]): Promise<number> {
  const r = await rom()
  if (!r) return 0
  const save = await loadSave()
  const out = berryAction(r, save, Date.now(), action, patch, value)
  if (action === BERRY_ASK.plant && out.value) save.dsCounts = { ...save.dsCounts, planted: (save.dsCounts?.planted ?? 0) + 1 } // villa
  if (out.changed) await writeSave(save)
  return out.value
}

/** Plants à dessiner ; null hors de Platine. `seen` : numéros des plants à l'écran. */
export async function sinnohPlants(seen: number[]): Promise<SinnohPlantView | null> {
  const r = await rom()
  if (!r || !Array.isArray(seen)) return null
  const save = await loadSave()
  const { patches, changed } = seeBerries(r, save, Date.now(), seen)
  if (changed) await writeSave(save)
  return plantView(r, patches)
}

export function plantView(r: NdsRom, patches: Record<number, { berry: number; stage: number; soil: number }>): SinnohPlantView {
  const out: SinnohPlantView = { patches: {}, art: {}, stepMs: berryLooks(r).stepMs }
  for (const [id, p] of Object.entries(patches)) {
    const key = `${p.berry}-${p.stage}-${p.soil}`
    out.patches[Number(id)] = key
    if (out.art[key]) continue
    const soil = berrySoilSheet(r, p.soil)
    if (soil) out.art[key] = { soil: soil.pngBase64, plant: berryPlantArt(r, p.berry, p.stage)?.sheet.pngBase64 }
  }
  return out
}
