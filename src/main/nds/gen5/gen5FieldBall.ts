// La Ball lancée des grandes scènes (commandes 526 à 529), en vraie 3D : deux modèles animés de l'archive a/2/0/1
// (le lancer puis l'ouverture ; le retour). Demandes : ['ball', 'jump' | 'appear', sorte, x, y, z, hauteur, images,
// puis la place du héros]. Les cases sont celles de la matrice, les hauteurs des demi-cases.
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { alphaAnim } from '../gen4/gen4GymTopple'
import { unpacked } from '../ndsRom'
import { everShown } from './gen5FieldFade'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import type { Gen5Scene } from './gen5Scene'

const ARCHIVE = 'a/2/0/1'
const FILES = [4, 0] // modèle de chaque sorte ; ses animations (joints, transparence) sont les fichiers suivants
const POSES = 32
const KEY = 80
const TILE = 16
const HALF = 8

function poses(scene: Gen5Scene, kind: number): { models: DsModel[]; frames: number } {
  const files = scene.rom.narc(ARCHIVE)
  const model = unpacked(files[FILES[kind]])
  const joint = parseAnim(unpacked(files[FILES[kind] + 1]))
  const name = parseBmd(model)?.name ?? ''
  const alpha = alphaAnim(unpacked(files[FILES[kind] + 2]), name)
  const frames = joint?.kind === 'joint' ? joint.frames : 1
  const count = Math.min(POSES, frames)
  const models = Array.from({ length: count }, (_, k) => {
    const f = Math.floor((k * frames) / count)
    const posed = parseBmd(model, { pose: joint?.kind === 'joint' ? joint.at(f) : undefined, listScale: true })
    const seen = alpha?.(f)
    return posed && { ...posed, parts: posed.parts.map((p) => ({ ...p, alpha: seen?.get(p.material) ?? p.alpha })) }
  }).flatMap((m) => m ?? [])
  return { models, frames }
}

export function ballMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const [kind, x, y, z, height, frames, hx, hy, hz] = ask.slice(2).map(Number)
  const none = { items: [], path: [], stands: [] }
  if (kind !== 0 && kind !== 1) return none
  const { models, frames: length } = poses(scene, kind)
  if (!models.length) return none
  const jump = ask[1] === 'jump'
  const posed = !jump && models.length > 1 ? { models, frames: models.length, door: false } : null
  // l'arc : immobile sur sa première pose ; l'ouverture : toutes les poses, sur place
  const id = packFieldModel(store, scene, { model: jump ? { ...models[0] } : everShown(models), pos: [0, 0, 0], prop: null }, posed)
  const at = [x * TILE + TILE / 2, y * HALF, z * TILE + TILE / 2]
  const steps = Math.max(1, jump ? frames : length)
  const hero = [hx, hy, hz]
  const [from, to] = !jump ? [at, at] : kind === 0 ? [hero, at] : [at, hero]
  const track: number[] = []
  for (let f = 0; f <= steps; f++) {
    const p = from.map((a, i) => a + ((to[i] - a) * f) / steps)
    if (jump) p[1] += (height * HALF * (f >= (steps + 1) >> 1 ? steps - f : f)) / steps
    track.push(...p)
  }
  const item: FieldMechItem = { key: KEY + kind, id, x: at[0], y: at[1], z: at[2], poses: posed ? models.length : 1, track }
  return { items: [item], path: [], stands: [], spin: steps + 1 }
}
