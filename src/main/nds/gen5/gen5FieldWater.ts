// L'effet sous l'eau des Ruines des Abysses, pour la vue en 3D : les bulles, la lumière au sol et les surfaces d'eau
// d'a/1/8/7, posées au milieu de la carte comme le jeu. Demande : ['water', 'rest'].
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { alphaAnim } from '../gen4/gen4GymTopple'
import { unpacked } from '../ndsRom'
import type { FieldStore } from './gen5FieldModel'
import { packScrolled } from './gen5FieldScroll'
import type { Gen5Scene } from './gen5Scene'

const ARCHIVE = 'a/1/8/7'
// [modèle, défilement de ses textures]
const PARTS: [number, number][] = [[1, 2], [3, 4], [5, 6]]
const ALPHA = 0 // transparence animée des bulles (premier modèle)
const CENTRE = 256 // unités du monde
const KEY = 80
const STEP = 6 // images du jeu entre deux poses de transparence

export function waterMech(store: FieldStore, scene: Gen5Scene): Omit<FieldMech, 'models' | 'textures'> {
  const files = scene.rom.narc(ARCHIVE)
  const items: FieldMechItem[] = []
  PARTS.forEach(([modelFile, animFile], n) => {
    const model = parseBmd(unpacked(files[modelFile]))
    const uv = parseAnim(unpacked(files[animFile]))
    if (!model || uv?.kind !== 'uv') return
    let posed: { models: DsModel[]; frames: number; door: boolean } | null = null
    if (n === 0) {
      const alpha = alphaAnim(unpacked(files[ALPHA]), model.name)
      if (alpha) {
        const models = Array.from({ length: Math.floor(uv.frames / STEP) }, (_, k) => {
          const seen = alpha(k * STEP)
          return { ...model, parts: model.parts.map((p) => ({ ...p, alpha: seen.get(p.material) ?? p.alpha })) }
        })
        posed = { models, frames: uv.frames - 1, door: false }
      }
    }
    const id = packScrolled(store, scene, model, uv, posed)
    items.push({ key: KEY + n, id, x: CENTRE, y: 0, z: CENTRE, poses: posed?.models.length ?? 1, ...(posed ? { loop: uv.frames - 1 } : {}) })
  })
  return { items, path: [], stands: [] }
}
