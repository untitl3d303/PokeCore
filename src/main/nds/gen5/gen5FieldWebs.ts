// Les deux grands cocons posés de la 3e arène, pour la vue en 3D : entiers, ou défaits une fois leur drapeau mis ; la
// commande du script qui les défait joue l'animation de la ROM. Demandes : ['web', 'rest', a, b], ['web', 'pop', rang].
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { citations } from './gen5FieldLift'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import { spotModels } from './gen5PhenomenaArt'
import type { Gen5Scene } from './gen5Scene'

export const WEB_GYM = 29
/** Drapeaux de la ROM : ce cocon est défait. */
export const WEB_FLAGS = [265, 266]
const ARCHIVE = 'a/1/3/5'
const ARCHIVE_ID = 135
const NAME = 'coccon'
const FLOOR_TILES = 20 // le second est deux étages plus haut
const WEB_KEY = 90
const TILE = 16

const spots = new WeakMap<NdsRom, number[][]>()

/** Cases [x, hauteur, z] des deux cocons : deux triplets d'octets suivis des trois animations du modèle (1, 2, 3). */
export function readWebSpots(rom: NdsRom): number[][] {
  let got = spots.get(rom)
  if (got) return got
  const found = new Map<string, number[][]>()
  for (const { data } of readGen5Modules(rom).overlays) {
    if (citations(data, ARCHIVE_ID) < 4) continue
    for (let o = 0; o + 18 <= data.length; o++) {
      if (![1, 2, 3].every((n, i) => data.readUInt32LE(o + 6 + i * 4) === n)) continue
      const [x, y, z, a, b, c] = data.subarray(o, o + 6)
      if (y === 0 && b === FLOOR_TILES && [x, z, a, c].every((v) => v > 0 && v < 32)) found.set(`${x},${z},${a},${c}`, [[x, y, z], [a, b, c]])
    }
  }
  if (found.size !== 1) throw new Error(`cocons posés : places introuvables (${[...found.keys()].join(' ; ')})`)
  spots.set(rom, (got = [...found.values()][0]))
  return got
}

export function webMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const places = readWebSpots(scene.rom)
  const models = spotModels(scene.rom, NAME, ARCHIVE, true)
  const none = { items: [], path: [], stands: [] }
  if (!models.length) return none
  const item = (n: number, poses: typeof models): FieldMechItem => {
    const posed = poses.length > 1 ? { models: poses, frames: poses.length, door: false } : null
    const id = packFieldModel(store, scene, { model: poses[0], pos: [0, 0, 0], prop: null }, posed)
    const [x, y, z] = places[n]
    return { key: WEB_KEY + n, id, x: x * TILE + TILE / 2, y: y * TILE, z: z * TILE + TILE / 2, poses: poses.length }
  }
  const rest = (n: number): typeof models => [models[Number(ask[2 + n]) ? models.length - 1 : 0]]
  if (ask[1] === 'rest') return { ...none, items: places.map((_, n) => item(n, rest(n))) }
  const n = Number(ask[2])
  // une pose pour deux images du jeu
  return places[n] ? { ...none, items: [item(n, models)], spin: models.length * 2 } : none
}
