// Range pour la vue en 3D un modèle posé à part dont les textures défilent (eau, lumière, traînées de vent) : son
// défilement remplace ceux du décor le temps de ranger.
import type { ModelAnim } from '../../../shared/ds3d/anim'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import type { Gen5Scene } from './gen5Scene'

export function packScrolled(store: FieldStore, scene: Gen5Scene, model: DsModel, uv: ModelAnim | null, posed: { models: DsModel[]; frames: number; door: boolean } | null = null): string {
  const own = store.motions
  if (uv?.kind === 'uv') {
    const times = Array.from({ length: Math.ceil(uv.frames / 2) }, (_, k) => k * 2)
    store.motions = (_i, p) => (uv.at(0).has(p.material) ? {
      period: uv.frames,
      times,
      uv: (f: number) => {
        const [su, sv, du, dv] = uv.at(f).get(p.material)!
        return [su, sv, du, dv - 1 + sv]
      }
    } : undefined)
  }
  const id = packFieldModel(store, scene, { model: posed?.models[0] ?? model, pos: [0, 0, 0], prop: null }, posed)
  store.motions = own
  return id
}
