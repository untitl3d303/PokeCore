// Fondus des matériaux d'un objet du décor (animation de couleurs, bloc MAT0) : seule la transparence change dans ceux
// qui tournent en boucle. La vue en 3D en fait des poses toutes faites.
import { g3dBlocks, g3dDict, u16, u32 } from '../../../shared/ds3d/g3d'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import { alphaAnim } from '../gen4/gen4GymTopple'

export interface Fade {
  frames: number
  at: (model: DsModel, frame: number) => DsModel
}

/** null : ce fichier n'est pas une animation de couleurs de ce modèle. */
export function gen5Fade(b: Buffer, name: string): Fade | null {
  const alpha = alphaAnim(b, name)
  if (!alpha) return null
  const block = g3dBlocks(b).get('MAT0')!
  const frames = u16(b, block + u32(b, g3dDict(b, block + 8)[0].at) + 4)
  return {
    frames,
    at: (model, frame) => {
      const seen = alpha(frame)
      return { ...model, parts: model.parts.map((p) => ({ ...p, alpha: seen.get(p.material) ?? p.alpha })) }
    }
  }
}

/**
 * Le rangement ne garde et ne trie les morceaux que d'après une pose : on lui montre pour chacun sa plus faible
 * transparence visible, pour qu'un morceau qui apparaît ou s'efface soit gardé et dessiné en transparence.
 */
export function everShown(poses: readonly DsModel[]): DsModel {
  return {
    ...poses[0],
    parts: poses[0].parts.map((p, i) => {
      const seen = poses.map((m) => m.parts[i].alpha).filter((a) => a > 0)
      return seen.length ? { ...p, alpha: Math.min(...seen) } : p
    })
  }
}
