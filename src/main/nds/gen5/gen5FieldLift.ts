// Monte-charges et ascenseurs d'Unys pour la vue en 3D (arène de Port Yoneuve et sa salle d'entrée) : les modèles de la
// ROM, leurs places (tables des modules de lieu, retrouvées par leur forme) et la course du plateau qui porte le héros.
// Demandes : ['lift', 'rest'], ['lift', 'gym', numéro, descente], ['lift', 'under', mode], ['lift', 'bottom', avec].
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd } from '../../../shared/ds3d/mdl0'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Events } from './gen5Events'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import { sceneShade, type Gen5Scene } from './gen5Scene'
import { unysZones } from './unysMap'

export const LIFT_GYM = 97
export const LIFT_HALL = 98
const ARCHIVE = 'a/1/3/8'
const ARCHIVE_ID = 138
const TILE = 16
const HEIGHT = 80 // course, en unités
const GYM_STEP = 3 // par image de jeu
const HALL_STEP = 2
const RIDER: [number, number] = [7, 4] // case du compagnon qui monte avec le héros
const LIFT_KEY = 1

export interface LiftSpots {
  gym: [number, number][] // x z des quatre plateaux
  hall: [number, number]
}

const spots = new WeakMap<NdsRom, LiftSpots>()

/** Arène : quatre vecteurs en rectangle dont chaque coin a son panneau à côté ; entrée : deux fois le même vecteur. */
export function readLiftSpots(rom: NdsRom): LiftSpots {
  let got = spots.get(rom)
  if (got) return got
  const signs = readGen5Events(rom, unysZones(rom)[LIFT_GYM]).signs as unknown as { x?: number; z?: number; pos?: { x: number; z: number } }[]
  const near = (x: number, z: number): boolean => signs.some((s) => Math.abs((s.pos?.x ?? s.x!) - x / TILE) < 3 && Math.abs((s.pos?.z ?? s.z!) - z / TILE) < 3)
  let gym: [number, number][] | null = null
  let hall: [number, number] | null = null
  for (const { data } of readGen5Modules(rom).overlays) {
    for (let o = 0; o + 48 <= data.length && !gym; o += 4) {
      const v = (k: number): number => data.readInt32LE(o + k * 4) / 4096
      if (v(1) || v(4) || v(7) || v(10) || v(0) !== v(6) || v(3) !== v(9) || v(2) !== v(5) || v(8) !== v(11)) continue
      const four: [number, number][] = [[v(0), v(2)], [v(3), v(5)], [v(6), v(8)], [v(9), v(11)]]
      if (v(3) > v(0) && v(8) > v(2) && four.every(([x, z]) => x % 8 === 0 && z % 8 === 0 && x > 0 && x < 4096 && near(x, z))) gym = four
    }
    // l'entrée : le module dont la liste de ressources cite quatre fichiers de l'archive de l'arène
    for (let o = 0; o + 24 <= data.length && !hall && citations(data) === 4; o += 4) {
      const v = (k: number): number => data.readInt32LE(o + k * 4) / 4096
      if (v(0) === v(3) && v(2) === v(5) && !v(1) && !v(4) && v(0) % TILE === 8 && v(2) % TILE === 8 && v(0) > 0 && v(0) < 512 && v(2) > 0 && v(2) < 512) hall = [v(0), v(2)]
    }
    if (gym && hall) break
  }
  if (!gym) throw new Error('ascenseurs : places introuvables')
  spots.set(rom, (got = { gym, hall: hall ?? [RIDER[0] * TILE + 8, RIDER[1] * TILE + 8] }))
  return got
}

/** Fiches de ressources (archive, fichier, 0) d'un module qui citent l'archive des ascenseurs. */
export function citations(data: Buffer, archive = ARCHIVE_ID): number {
  let n = 0
  for (let o = 0; o + 12 <= data.length; o += 4) if (data.readUInt32LE(o) === archive && data.readUInt32LE(o + 4) < 32 && !data.readUInt32LE(o + 8)) n++
  return n
}

/** Modèle de l'archive de l'arène, trouvé par son nom. */
function model(store: FieldStore, scene: Gen5Scene, name: string): string | null {
  for (const f of scene.rom.narc(ARCHIVE)) {
    const b = unpacked(f)
    const m = b.toString('latin1', 0, 4) === 'BMD0' ? parseBmd(b, { listScale: true, shade: sceneShade(scene, null) }) : null
    if (m?.name === name) return packFieldModel(store, scene, { model: m, pos: [0, 0, 0], prop: null })
  }
  return null
}

/** Hauteurs à chaque image d'un bout à l'autre ; départ égal à l'arrivée : une seule. */
export function liftCourse(from: number, to: number, step: number): number[] {
  const n = Math.ceil(Math.abs(to - from) / step)
  return Array.from({ length: n + 1 }, (_, k) => (k === n ? to : from + Math.sign(to - from) * step * k))
}

export function liftMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const at = readLiftSpots(scene.rom)
  const gym = scene.zone.id === LIFT_GYM
  const [what, a, b] = [ask[1], Number(ask[2]), Number(ask[3])]
  // salle d'entrée : mode 2, le plateau à deux ; 1 : descente ; 0 : montée
  const two = !gym && (what === 'under' ? a === 2 : what === 'bottom' && a === 1)
  const name = gym ? 'lift_work01' : two ? 'lift_yacon01' : 'lift_entrance01'
  const id = model(store, scene, name)
  if (!id) return { items: [], path: [], stands: [] }
  const places = gym ? at.gym : [at.hall]
  const item = (n: number, y: number): FieldMechItem => ({ key: LIFT_KEY + n, id, x: places[n][0], y, z: places[n][1], poses: 1 })
  if (what === 'rest') return { items: places.map((_, n) => item(n, 0)), path: [], stands: [] }
  const n = gym ? a : 0
  if (!places[n]) return { items: [], path: [], stands: [] }
  const climb =
    what === 'gym' ? (b ? liftCourse(HEIGHT, 0, GYM_STEP) : liftCourse(0, HEIGHT, GYM_STEP))
    : what === 'bottom' ? [-HEIGHT]
    : a === 1 ? liftCourse(0, -HEIGHT, HALL_STEP) : liftCourse(-HEIGHT, 0, HALL_STEP)
  const track = climb.flatMap((y) => [places[n][0], y, places[n][1]])
  const rider = [RIDER[0] * TILE + 8, RIDER[1] * TILE + 8]
  return {
    items: [{ ...item(n, climb[climb.length - 1]), track, stay: true }],
    path: [],
    stands: [],
    climb,
    riders: two ? [climb.flatMap((y) => [rider[0], y, rider[1]])] : []
  }
}
