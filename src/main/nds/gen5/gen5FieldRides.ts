// Trajets d'Unys pour la vue en 3D : cocons de la 3e arène (courbe : échelle, angles, place) et wagonnets de Méanville
// (animation de la voiture et courbe du siège, dans la même image). Demandes : ['cocoon', rang], ['coaster', 'rest', côtés
// des quatre aiguillages], ['coaster', 'ride', navette, côté, station de départ]. L'état et l'arrivée restent ceux du jeu.
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { unpacked, type NdsRom } from '../ndsRom'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import { readGen5Modules } from './gen5Code'
import { sceneShade, type Gen5Scene } from './gen5Scene'
import { COASTER, readCoaster } from './unysCoaster'
import { unysMap } from './unysMap'

type Parts = Omit<FieldMech, 'models' | 'textures'>
const NONE: Parts = { items: [], path: [], stands: [] }
const COCOONS = 'a/1/3/5'
const BUBBLE = 12 // le cocon qui entoure le joueur en route
const HALL = 256 // les courbes des cocons sont comptées depuis ce point, en x et z
const COCOON_POSES = 40
const CARS = 'a/2/9/2'
const [CAR_MODEL, LEVER_MODEL, FIRST_RAIL, FIRST_CURVE] = [0, 2, 19, 31]
// animations d'aiguillage (une par côté) : des leviers dès 3 (par navette), des rails dès 23 (par modèle de rail)
const [LEVER_ANIMS, RAIL_ANIMS] = [3, 23]
const LEVER_KEY = 80
// les leviers, rangés d'ouest en est : à quelle navette chacun appartient (ordre supposé ; places vérifiées)
const LEVER_CARS = [1, 3, 0, 2]
const ANIM_OF_CURVE = 20 // fichier d'animation d'une voiture = fichier de courbe du même trajet moins 20
const CAR_POSES = 140
const SEAT = 32 // hauteur des origines
const [COCOON_KEY, CAR_KEY, RAIL_KEY] = [50, 60, 70]

/** Courbe de la ROM : par image, les groupes présents (échelle, angles en degrés, place), trois nombres chacun. */
export function readCurve(b: Buffer): { frames: number; at: (frame: number) => { scale: number[]; turn: number[]; place: number[] } } {
  const frames = b.readUInt32LE(0)
  const has = [b[4], b[5], b[6]]
  const each = (has[0] + has[1] + has[2]) * 12
  return {
    frames,
    at: (frame) => {
      let o = 8 + Math.max(0, Math.min(frames - 1, frame)) * each
      const [scale, turn, place] = has.map((on, i) => {
        if (!on) return i ? [0, 0, 0] : [1, 1, 1]
        const v = [0, 4, 8].map((k) => b.readFloatLE(o + k))
        o += 12
        return v
      })
      return { scale, turn, place }
    }
  }
}

/** Modèle mis à l'échelle puis tourné (x, y, z dans cet ordre). */
function shaped(model: DsModel, scale: number[], turn: number[]): DsModel {
  const [a, b, c] = turn.map((d) => (d * Math.PI) / 180)
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)]
  const parts = model.parts.map((p) => {
    const pos = new Float32Array(p.pos.length)
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [p.pos[i] * scale[0], p.pos[i + 1] * scale[1], p.pos[i + 2] * scale[2]]
      const [y1, z1] = [y * ca - z * sa, y * sa + z * ca]
      const [x2, z2] = [x * cb + z1 * sb, z1 * cb - x * sb]
      pos.set([x2 * cc - y1 * sc, x2 * sc + y1 * cc, z2], i)
    }
    return { ...p, pos }
  })
  return { ...model, parts }
}

const samples = (count: number, max: number): number[] => {
  const n = Math.max(1, Math.min(count, max))
  return Array.from({ length: n }, (_, k) => (n === 1 ? 0 : Math.round((k * (count - 1)) / (n - 1))))
}

function pack(store: FieldStore, scene: Gen5Scene, models: DsModel[], pos: [number, number, number]): { id: string; poses: number } {
  const posed = models.length > 1 ? { models, frames: models.length, door: false } : null
  return { id: packFieldModel(store, scene, { model: models[0], pos, prop: null }, posed), poses: models.length }
}

/** Fiche `ride` (rang dans readCocoons) : courbe rang / 2, à l'envers une fois sur deux. */
export function cocoonMech(store: FieldStore, scene: Gen5Scene, ride: number): Parts {
  const files = scene.rom.narc(COCOONS)
  const curve = files[ride >> 1] && readCurve(unpacked(files[ride >> 1]))
  const model = parseBmd(unpacked(files[BUBBLE]), { listScale: true, shade: sceneShade(scene, null) })
  if (!curve || !model) return NONE
  const frame = (k: number): number => (ride & 1 ? curve.frames - 1 - k : k)
  const path = Array.from({ length: curve.frames }, (_, k) => {
    const [x, y, z] = curve.at(frame(k)).place
    return [x + HALL, y, z + HALL]
  }).flat()
  const poses = samples(curve.frames, COCOON_POSES).map((k) => {
    const { scale, turn } = curve.at(frame(k))
    return shaped(model, scale, turn)
  })
  const got = pack(store, scene, poses, [HALL, 0, HALL])
  // le jeu recule la caméra de 200 en 20 images, et revient en 10 à l'arrivée
  return { items: [{ key: COCOON_KEY, ...got, x: path[0], y: path[1], z: path[2], track: path }], path, stands: [], zoom: [200, 20, 10] }
}

export interface CoasterTables {
  curves: number[] // fichier de courbe de chaque trajet (navette × 2 + côté)
  frames: [number, number][] // images d'arrêt de chaque trajet : départ, autre station
  origins: number[][] // place de chaque voiture (et de ses rails)
  levers: number[][] // place du levier de chaque navette
}

/** Les trois tables du module des montagnes russes, retrouvées par leur forme et vérifiées par les courbes. */
export function findCoaster(data: Buffer, lengths: ReadonlyMap<number, number>, stops: [number, number][], spots: { x: number; z: number }[]): Partial<CoasterTables> {
  const out: Partial<CoasterTables> = {}
  for (let o = 0; o + 32 <= data.length; o += 4) {
    const files = Array.from({ length: 8 }, (_, i) => data.readUInt32LE(o + i * 4))
    if (new Set(files).size === 8 && files.every((f) => lengths.has(f))) out.curves = files
  }
  const curves = out.curves
  if (!curves) return out
  for (let o = 0; o + 64 <= data.length; o += 4) {
    const v = Array.from({ length: 16 }, (_, i) => data.readUInt32LE(o + i * 4))
    const fits = v.every((x, i) => {
      const p = i >> 1
      if (!(i & 1)) return x === 0
      return !(x & 0xfff) && (stops[p][1] < 0 ? x === 0 : x > 0 && x >> 12 < lengths.get(curves[p])!)
    })
    if (fits) out.frames = Array.from({ length: 8 }, (_, p) => [0, v[p * 2 + 1] >> 12])
  }
  // la voiture attend à sa première station : son origine est deux cases au nord de la niche
  const origins: number[][] = []
  for (let car = 0; car < 4; car++) {
    const spot = spots[stops[car * 2][0]]
    for (let o = 0; o + 12 <= data.length; o += 4) {
      const [x, y, z] = [0, 4, 8].map((k) => data.readInt32LE(o + k))
      if (y !== SEAT * 4096 || x % 4096 || z % 4096 || x <= 0 || z <= 0) continue
      if (Math.floor(x / 4096 / 16) === spot.x && Math.floor(z / 4096 / 16) === spot.z - 2) origins[car] = [x / 4096, SEAT, z / 4096]
    }
  }
  if (origins.filter(Boolean).length === 4) out.origins = origins
  // les leviers : les autres places à la même hauteur dans ce module
  const others = new Map<string, number[]>()
  for (let o = 0; o + 12 <= data.length; o += 4) {
    const [x, y, z] = [0, 4, 8].map((k) => data.readInt32LE(o + k) / 4096)
    if (y === SEAT && x % 16 === 8 && z % 16 === 8 && x > 0 && z > 0 && x < 2048 && z < 2048 && !origins.some((p) => p?.[0] === x && p[2] === z)) others.set(`${x},${z}`, [x, y, z])
  }
  if (others.size === 4) {
    const levers: number[][] = []
    ;[...others.values()].sort((a, b) => a[0] - b[0]).forEach((p, i) => (levers[LEVER_CARS[i]] = p))
    out.levers = levers
  }
  return out
}

const tables = new WeakMap<NdsRom, CoasterTables & { stops: [number, number][] }>()
export function readCoasterRide(rom: NdsRom): CoasterTables & { stops: [number, number][] } {
  let got = tables.get(rom)
  if (got) return got
  const { stops, spots } = readCoaster(rom, unysMap(rom, COASTER, 0))
  const lengths = new Map<number, number>()
  const files = rom.narc(CARS)
  for (let f = FIRST_CURVE; f < files.length; f++) {
    const b = unpacked(files[f])
    if (b.length > 8 && !b[4] && b[5] === 1 && b[6] === 1) lengths.set(f, b.readUInt32LE(0))
  }
  for (const { data } of readGen5Modules(rom).overlays) {
    const found = findCoaster(data, lengths, stops, spots)
    if (found.curves && found.frames && found.origins && found.levers) tables.set(rom, (got = { ...(found as CoasterTables), stops }))
  }
  if (!got) throw new Error('montagnes russes : tables des trajets introuvables')
  return got
}

/** Rail de chaque navette : celui dont la boîte colle à ses deux trajets (rang depuis FIRST_RAIL). */
export function railOf(rom: NdsRom, t: CoasterTables): number[] {
  const files = rom.narc(CARS)
  const box = (points: number[][]): number[] => [0, 2].flatMap((k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))])
  const rails = [0, 1, 2, 3].map((r) => {
    const points = (parseBmd(unpacked(files[FIRST_RAIL + r]), { listScale: true })?.parts ?? []).flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]))
    return box(points)
  })
  return [0, 1, 2, 3].map((c) => {
    const way = box([0, 1].flatMap((side) => {
      const curve = readCurve(unpacked(files[t.curves[c * 2 + side]]))
      return Array.from({ length: curve.frames }, (_, k) => curve.at(k).place)
    }))
    const off = rails.map((r) => r.reduce((sum, v, i) => sum + Math.abs(v - way[i]), 0))
    return off.indexOf(Math.min(...off))
  })
}

/** Un modèle de l'archive dans l'état d'un aiguillage : la dernière image de son animation de texture. */
function switched(scene: Gen5Scene, file: number, animFile: number): DsModel | null {
  const files = scene.rom.narc(CARS)
  const model = parseBmd(unpacked(files[file]), { listScale: true, shade: sceneShade(scene, null) })
  const anim = parseAnim(unpacked(files[animFile]))
  if (!model || anim?.kind !== 'uv') return model
  const shift = anim.at(anim.frames - 1)
  return {
    ...model,
    parts: model.parts.map((p) => {
      const s = shift.get(p.material)
      return s ? { ...p, uv: p.uv.map((v, i) => (i % 2 ? v * s[1] + s[3] : v * s[0] + s[2])) } : p
    })
  }
}

/** La voiture d'un trajet aux images demandées (animation d'articulations, comptée depuis son origine). */
function car(store: FieldStore, scene: Gen5Scene, t: CoasterTables, path: number, frames: number[]): { id: string; poses: number } | null {
  const files = scene.rom.narc(CARS)
  const anim = parseAnim(unpacked(files[t.curves[path] - ANIM_OF_CURVE]))
  if (anim?.kind !== 'joint') return null
  const models = frames.flatMap((f) => parseBmd(unpacked(files[CAR_MODEL]), { pose: anim.at(f), listScale: true, shade: sceneShade(scene, null) }) ?? [])
  return models.length === frames.length ? pack(store, scene, models, t.origins[path >> 1] as [number, number, number]) : null
}

const item = (key: number, got: { id: string; poses: number }, [x, y, z]: number[]): FieldMechItem => ({ key, ...got, x, y, z })

export function coasterMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Parts {
  const { rom } = scene
  const t = readCoasterRide(rom)
  // 'lever' : après un aiguillage, levier et rail de cette navette seulement (leurs animations sont des états fixes)
  if (ask[1] !== 'ride') {
    const only = ask[1] === 'lever' ? Number(ask[2]) : -1
    const rails = railOf(rom, t)
    const items = t.origins.flatMap((origin, c) => {
      if (only >= 0 && c !== only) return []
      const side = Number(ask[only < 0 ? 2 + c : 3]) === 1 ? 1 : 0
      const got = car(store, scene, t, c * 2 + side, [0])
      const rail = switched(scene, FIRST_RAIL + rails[c], RAIL_ANIMS + rails[c] * 2 + side)
      const lever = switched(scene, LEVER_MODEL, LEVER_ANIMS + c * 2 + side)
      const put = (key: number, m: DsModel | null, at: number[]): FieldMechItem[] => (m ? [item(key, pack(store, scene, [m], at as [number, number, number]), at)] : [])
      return [...(got ? [item(CAR_KEY + c, got, origin)] : []), ...put(RAIL_KEY + c, rail, origin), ...put(LEVER_KEY + c, lever, t.levers[c])]
    })
    return { items, path: [], stands: [] }
  }
  const [c, side, from] = ask.slice(2, 5).map(Number)
  const p = c * 2 + side
  const curve = readCurve(unpacked(rom.narc(CARS)[t.curves[p]]))
  // d'une station à l'autre en avançant toujours : le circuit reboucle ; une seule station : un tour complet
  const [a, b] = [t.frames[p][from], t.frames[p][t.stops[p][1] < 0 ? 0 : 1 - from]]
  const length = (((b - a) % curve.frames) + curve.frames) % curve.frames || curve.frames
  const frames = Array.from({ length: length + 1 }, (_, k) => (a + k) % curve.frames)
  const origin = t.origins[c]
  const path = frames.flatMap((f) => curve.at(f).place.map((v, i) => v + origin[i]))
  const got = car(store, scene, t, p, samples(frames.length, CAR_POSES).map((k) => frames[k]))
  // le jeu cache le joueur tout le trajet : seule la voiture roule
  return { items: got ? [item(CAR_KEY + c, got, origin)] : [], path, stands: [], hide: true }
}
