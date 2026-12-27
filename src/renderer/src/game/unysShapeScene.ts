// Blanc 2, combats à trois : les sols du décor 3D comme le jeu les pose. Triple : sols agrandis de moitié.
// Rotatif : un sol à part, le même des deux côtés, avancé pour le joueur et reculé pour l'adversaire.
import { GROUND_Z, type DsBattleScene } from '@shared/ds3d/battleScene'
import type { DsModel } from '@shared/ds3d/mdl0'

const TRIPLE_SCALE = 1.5
const ROTATION_Z = [10, -15] // unités du terrain ; l'affichage ajoute GROUND_Z, retiré ici

const placed = (m: DsModel | null, k: number, dz: number): DsModel | null =>
  m && { ...m, parts: m.parts.map((p) => ({ ...p, pos: p.pos.map((v, i) => v * k + (i % 3 === 2 ? dz : 0)) })) }

export function unysShapeScene(scene: DsBattleScene, shape: 'triple' | 'rotation' | null): DsBattleScene {
  if (!shape) return scene
  if (shape === 'triple') return { ...scene, stages: [placed(scene.stages[0], TRIPLE_SCALE, 0), placed(scene.stages[1], TRIPLE_SCALE, 0)] }
  if (!scene.turn) return scene
  return { ...scene, stages: [placed(scene.turn, 1, ROTATION_Z[0] - GROUND_Z[0]), placed(scene.turn, 1, ROTATION_Z[1] - GROUND_Z[1])] }
}
