// La 6e arène pour la vue en 3D (a/1/2/2) : le grand ventilateur, les dix-sept petits, les deux portes et les traînées
// de vent, qui forcissent avant la rafale. Demandes : ['wind', 'rest'], ['wind', force 0 à 2].
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { unpacked } from '../ndsRom'
import type { FieldStore } from './gen5FieldModel'
import { packScrolled } from './gen5FieldScroll'
import type { Gen5Scene } from './gen5Scene'

const ARCHIVE = 'a/1/2/2'
const [CENTRE, FAN, DOOR] = [[0, 1], [2, 3], [4, 5]]
const WINDS = [[7, 8], [9, 10], [11, 12]] // traînées : douces, moyennes, fortes
const SHOWN = [[0], [0, 1], [1, 2]] // celles de chaque force
const CENTRE_SPEED = [1, 2, 3]
const FAN_SPEED = [2, 5, 11]
const FANS = [[10, 8], [12, 8], [1, 13], [12, 17], [21, 18], [7, 20], [1, 22], [19, 25], [6, 26], [16, 27], [4, 28], [21, 33], [3, 34], [1, 41], [21, 41], [9, 42], [13, 42]]
const DOORS = [[11, 26], [11, 36]]
const [KEY, TILE, POSES] = [40, 16, 20]

export function windMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const files = scene.rom.narc(ARCHIVE)
  const stage = Math.min(2, Number(ask[1]) || 0)
  const items: FieldMechItem[] = []
  /** Modèle tournant : ses poses, et le nom rangé. */
  const spun = ([modelFile, animFile]: number[], count: number): { id: string; poses: number; frames: number } | null => {
    const raw = unpacked(files[modelFile])
    const model = parseBmd(raw)
    const joint = parseAnim(unpacked(files[animFile]))
    if (!model || joint?.kind !== 'joint') return null
    const models = Array.from({ length: count }, (_, k) => parseBmd(raw, { pose: joint.at(Math.floor((k * joint.frames) / count)) }) as DsModel)
    return { id: packScrolled(store, scene, model, null, { models, frames: joint.frames, door: false }), poses: count, frames: joint.frames }
  }
  const put = (key: number, id: string, x: number, z: number, poses = 1, loop?: number): void => {
    items.push({ key: KEY + key, id, x: x * TILE, y: 0, z: z * TILE, poses, ...(loop ? { loop } : {}) })
  }
  const centre = spun(CENTRE, POSES)
  if (centre) put(0, centre.id, 0, 0, centre.poses, Math.round(centre.frames / CENTRE_SPEED[stage]))
  const fan = spun(FAN, POSES)
  if (fan) FANS.forEach(([x, z], n) => put(1 + n, fan.id, x, z, fan.poses, Math.round(fan.frames / FAN_SPEED[stage])))
  const door = parseBmd(unpacked(files[DOOR[0]]))
  if (door) {
    const id = packScrolled(store, scene, door, null)
    DOORS.forEach(([x, z], n) => put(20 + n, id, x, z))
  }
  WINDS.forEach(([modelFile, animFile], n) => {
    const model = parseBmd(unpacked(files[modelFile]))
    if (!model) return
    // une traînée qui n'est pas de cette force reste à sa place, sous le sol
    const id = packScrolled(store, scene, model, parseAnim(unpacked(files[animFile])))
    items.push({ key: KEY + 30 + n, id, x: 0, y: SHOWN[stage].includes(n) ? 0 : -10000, z: 0, poses: 1 })
  })
  return { items, path: [], stands: [] }
}
