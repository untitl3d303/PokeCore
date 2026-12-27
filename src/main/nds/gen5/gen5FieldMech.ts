// Mécanismes d'Unys pour la vue en 3D, avec les modèles et les animations de la ROM : statues de la 7e arène (les courbes
// du héros et les animations des statues partagent les mêmes images), nénuphar de la 8e, et les trajets (gen5FieldRides). Demandes : ['statue', 'place',
// étage, colonne], ['statue', 'move', étage, colonne, sens], ['raft'], ['actor', numéro] (habitant fait d'un modèle). L'état reste celui du jeu : ici, seule l'image.
import { windMech } from './gen5FieldWind'
import { stadiumMech } from './gen5Stadium'
import { waterMech } from './gen5FieldWater'
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { statueNext } from '../../../shared/unysRunStatues'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Actors } from './gen5Actors'
import { ballMech } from './gen5FieldBall'
import { fieldTextureIds, packFieldModel, type FieldStore } from './gen5FieldModel'
import { liftMech } from './gen5FieldLift'
import { webMech } from './gen5FieldWebs'
import { coasterMech, cocoonMech } from './gen5FieldRides'
import { sceneShade, type Gen5Scene } from './gen5Scene'
import { CENTER, readStatues, statueMoves, statuePlaces, statuePoint, type Curve, type Move } from './unysStatues'

const POSES = 24 // images toutes faites d'un trajet
const STATUE_ARCHIVE = 'a/1/6/0'
const PARTS = [[0x0e, 0x0f], [0, 4], [1, 5], [2, 6], [3, 7]] // modèle, animation (comme unysStatueProps)
export const RAFT_KEY = 100

/** Habitant fait d'un modèle (rochers, blocs de mur) : posé à sa place en vrai modèle ; x y z = son décalage. */
function actorMech(store: FieldStore, scene: Gen5Scene, code: number): Omit<FieldMech, 'models' | 'textures'> {
  const actor = readGen5Actors(scene.rom).get(code)
  const model = actor?.kind === 'model' ? parseBmd(unpacked(scene.rom.narc('a/0/4/8')[actor.resource]), { shade: sceneShade(scene, null) }) : null
  if (!model) return { items: [], path: [], stands: [] }
  const id = packFieldModel(store, scene, { model, pos: [0, 0, 0], prop: null })
  return { items: [{ key: code, id, ...actor!.offset, poses: 1 }], path: [], stands: [] }
}

/** Images de chaque morceau de statue pendant un trajet : [morceau, première, dernière]. */
export function statueRanges(rom: NdsRom, m: Move): [number, number, number][] {
  const t = readStatues(rom)
  const s = t.steps[(m.tier * 3 + m.column) * 4 + m.dir]
  const range = (c: Curve): [number, number] => [c.start, c.end]
  const out: [number, number, number][] = [[0, ...range(t.curves[s.player])]]
  if (s.has1 && s.object) out.push([s.object, ...range(t.curves[s.curve1])])
  return out
}

/** Dernière image de chaque morceau à une place : celles du plus court chemin depuis l'entrée. */
export function statueRest(rom: NdsRom, tier: number, column: number): number[] {
  const moves = statueMoves(rom)
  const todo = [{ tier: 0, column: CENTER, frames: PARTS.map(() => 0) }]
  for (let i = 0; i < todo.length; i++) {
    const p = todo[i]
    if (p.tier === tier && p.column === column) return p.frames
    for (const m of moves) {
      if (m.tier !== p.tier || m.column !== p.column) continue
      const [t, c] = statueNext(m.tier, m.column, m.dir)
      if (todo.some((q) => q.tier === t && q.column === c)) continue
      const frames = [...p.frames]
      for (const [object, , end] of statueRanges(rom, m)) frames[object] = end
      todo.push({ tier: t, column: c, frames })
    }
  }
  return todo[0].frames
}

/** Range un morceau de statue avec les images demandées ; les morceaux invisibles sont retirés au rangement. */
function statuePart(store: FieldStore, scene: Gen5Scene, object: number, frames: number[]): { id: string; poses: number } | null {
  const files = scene.rom.narc(STATUE_ARCHIVE)
  const [model, anim] = PARTS[object]
  const a = parseAnim(unpacked(files[anim]))
  const read = (frame: number): DsModel | null => parseBmd(unpacked(files[model]), { pose: a?.kind === 'joint' ? a.at(frame) : undefined, listScale: true, shade: sceneShade(scene, null) })
  const models = frames.flatMap((f) => read(f) ?? [])
  if (!models.length || models.length !== frames.length) return null
  const at = readStatues(scene.rom).offsets[object] as [number, number, number]
  const posed = models.length > 1 ? { models, frames: models.length, door: false } : null
  return { id: packFieldModel(store, scene, { model: models[0], pos: at, prop: null }, posed), poses: models.length }
}

function statueMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const { rom } = scene
  const t = readStatues(rom)
  const moves = statueMoves(rom)
  const [tier, column, dir] = ask.slice(2).map(Number)
  const items: FieldMechItem[] = []
  const add = (object: number, frames: number[]): void => {
    const got = statuePart(store, scene, object, frames)
    const [x, y, z] = t.offsets[object]
    if (got) items.push({ key: object, id: got.id, x, y, z, poses: got.poses })
  }
  const move = ask[1] === 'move' ? moves.find((m) => m.tier === tier && m.column === column && m.dir === dir) : undefined
  const path: number[] = []
  let at = [tier, column]
  if (move) {
    for (const [object, from, to] of statueRanges(rom, move)) add(object, Array.from({ length: POSES }, (_, k) => Math.round(from + ((to - from) * k) / (POSES - 1))))
    const curve = t.curves[t.steps[(tier * 3 + column) * 4 + dir].player]
    for (let k = 0; k <= Math.abs(curve.end - curve.start); k++) path.push(...statuePoint(rom, curve, 0, curve.start + (curve.end < curve.start ? -k : k)))
    at = statueNext(tier, column, dir)
  } else statueRest(rom, tier, column).forEach((f, object) => add(object, [f]))
  const places = statuePlaces(moves)
  const place = places.find((p) => p.tier === at[0] && p.column === at[1]) ?? places[0]
  if (!move) path.push(place.x * 16 + 8, place.y * 16, place.z * 16 + 8)
  // d'abord ceux qui sont là maintenant, puis les plateaux que le jeu rend praticables
  // les Vétérans portés suivent leur morceau, de sa première image à la dernière
  const followers: number[][] = []
  if (move) {
    const s = t.steps[(tier * 3 + column) * 4 + dir]
    for (const [on, i] of [[s.has1, s.curve1], [s.has1 && s.has2, s.curve2]] as const) {
      if (!on) continue
      const c = t.curves[i]
      followers.push(Array.from({ length: Math.abs(c.end - c.start) + 1 }, (_, k) => statuePoint(rom, c, s.object, c.start + (c.end < c.start ? -k : k))).flat())
    }
  }
  const riders = move ? move.riders : place.riders.map((r) => ({ ...r, y: moves.flatMap((m) => m.riders).find((q) => q.actor === r.actor && q.x === r.x && q.z === r.z)?.y ?? place.y }))
  const stands = [place, ...riders].flatMap((p) => [p.x, p.z, p.y * 16])
  for (const p of t.plates) for (let i = 0; i < p.width * p.depth; i++) stands.push(p.x + (i % p.width), p.z + Math.floor(i / p.width), p.y * 16)
  return { items, path, stands, riders: followers }
}

/** Le nénuphar (modèle 0 de l'archive des nénuphars), dessus à son origine. */
function raftMech(store: FieldStore, scene: Gen5Scene): Omit<FieldMech, 'models' | 'textures'> {
  const model = parseBmd(unpacked(scene.rom.narc('a/2/7/6')[0]), { shade: sceneShade(scene, null) })
  if (!model) return { items: [], path: [], stands: [] }
  let top = 0
  for (const p of model.parts) for (let i = 1; i < p.pos.length; i += 3) top = Math.max(top, p.pos[i])
  const id = packFieldModel(store, scene, { model, pos: [0, 0, 0], prop: null })
  return { items: [{ key: RAFT_KEY, id, x: 0, y: -top, z: 0, poses: 1 }], path: [], stands: [] }
}

type Mech = (store: FieldStore, scene: Gen5Scene, ask: readonly string[]) => Omit<FieldMech, 'models' | 'textures'>
// La seule liste des mécanismes : answerField (gen5FieldPack) s'en sert aussi pour reconnaître une demande.
const MECHS: Record<string, Mech> = {
  statue: statueMech,
  cocoon: (store, scene, ask) => cocoonMech(store, scene, Number(ask[1])),
  coaster: coasterMech,
  actor: (store, scene, ask) => actorMech(store, scene, Number(ask[1])),
  lift: liftMech,
  ball: ballMech,
  web: webMech,
  water: waterMech,
  wind: windMech,
  stadium: stadiumMech,
  raft: raftMech
}
export const FIELD_MECHS: readonly string[] = Object.keys(MECHS)

export function fieldMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[], have: ReadonlySet<string>): FieldMech {
  const got = (MECHS[ask[0]] ?? raftMech)(store, scene, ask)
  return withAssets(store, got, have)
}

/** Ajoute les modèles et textures que la fenêtre n'a pas encore. */
export function withAssets(store: FieldStore, got: Omit<FieldMech, 'models' | 'textures'>, have: ReadonlySet<string>): FieldMech {
  const models = [...new Set(got.items.map((i) => i.id))].filter((id) => !have.has(id)).map((id) => store.models.get(id)!)
  const textures = [...new Set(models.flatMap(fieldTextureIds))].filter((id) => !have.has(id)).map((id) => store.textures.get(id)!)
  return { ...got, models, textures }
}
