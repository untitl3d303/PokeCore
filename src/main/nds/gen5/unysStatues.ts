// 7e arène (zone 121) : deux statues de dragon portent le joueur d'étage en étage jusqu'au Champion, et approchent les
// Vétérans de l'autre tête. Le code du jeu s'en charge : ses tables se retrouvent dans les modules par leur forme.
import { parseAnim } from '../../../shared/ds3d/anim'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { statueMask, statueNext, type Rider, type StatueMove, type StatuePlace } from '../../../shared/unysRunStatues'
import { LIFT } from '../gen4/gen4Heights'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import type { Gen5Instance } from './gen5Scene'

export const STATUE_GYM = 121
const ARCHIVE = 'a/1/6/0'
const CURVE_FILES = 0x15 // six courbes à la suite
const CURVES = 32
const STATES = 9 // états de la statue
const HEAD = 41 // demi-largeur du dessus de la tête (unités)
const TIERS = 4
const COLUMNS = 3
export const CENTER = 2
export interface Curve { file: number; start: number; end: number }
export interface Step { player: number; object: number; curve1: number; actor1: number; curve2: number; actor2: number; has1: boolean; has2: boolean; shake: boolean }

const run = (b: Buffer, o: number): number => {
  let n = 0
  while (o + n * 12 + 12 <= b.length) {
    const [f, s, e] = [0, 4, 8].map((k) => b.readUInt32LE(o + n * 12 + k))
    if (f > 5 || s > 2000 || e > 2000 || s === e) break
    n++
  }
  return n
}

/** 32 fiches de 12 octets {fichier, début, fin} qui emploient les six fichiers. */
export function findCurves(b: Buffer): Curve[][] {
  const out: Curve[][] = []
  for (let o = 0; o + CURVES * 12 <= b.length; o += 4) {
    if (run(b, o) !== CURVES || (o >= 12 && run(b, o - 12) > 0)) continue
    const list = Array.from({ length: CURVES }, (_, i) => ({ file: b.readUInt32LE(o + i * 12), start: b.readUInt32LE(o + i * 12 + 4), end: b.readUInt32LE(o + i * 12 + 8) }))
    if (new Set(list.map((c) => c.file)).size === 6) out.push(list)
  }
  return out
}

const stepAt = (b: Buffer, o: number): Step | null => {
  const h = Array.from({ length: 6 }, (_, i) => b.readUInt16LE(o + i * 2))
  const w = Array.from({ length: 3 }, (_, i) => b.readUInt32LE(o + 12 + i * 4))
  if (h[0] >= CURVES || h[1] >= 5 || h[2] >= CURVES || h[3] >= 16 || h[4] >= CURVES || h[5] >= 16 || w.some((v) => v > 1)) return null
  return { player: h[0], object: h[1], curve1: h[2], actor1: h[3], curve2: h[4], actor2: h[5], has1: w[0] === 1, has2: w[1] === 1, shake: w[2] === 1 }
}

/** [étage][colonne][sens], 24 octets : depuis l'entrée aucun autre personnage ne bouge. */
export function findSteps(b: Buffer): Step[][] {
  const count = TIERS * COLUMNS * 4
  const out: Step[][] = []
  for (let o = 0; o + count * 24 <= b.length; o += 4) {
    const list: Step[] = []
    while (list.length < count) {
      const s = stepAt(b, o + list.length * 24)
      if (!s || (list.length < COLUMNS * 4 && (s.player || s.has1 || s.has2))) break
      list.push(s)
    }
    if (list.length === count && list.filter((s) => s.has1).length >= 8 && new Set(list.map((s) => s.player)).size >= 10) out.push(list)
  }
  return out
}

/** État de la statue, [étage][colonne][étage battu]. */
export function findStages(b: Buffer): number[][] {
  const out: number[][] = []
  for (let o = 0; o + 96 <= b.length; o += 4) {
    let n = 0
    while (n < 24 && b.readUInt32LE(o + n * 4) < STATES) n++
    if (n < 24) continue
    const v = Array.from({ length: 24 }, (_, i) => b.readUInt32LE(o + i * 4))
    if (v.slice(0, 5).every((x) => !x) && v[5] && new Set(v).size >= 6) out.push(v)
  }
  return out
}

/** Décalage des cinq modèles : quatre pareils, le premier à part. */
export function findOffsets(b: Buffer): number[][][] {
  const out: number[][][] = []
  for (let o = 0; o + 60 <= b.length; o += 4) {
    const v = Array.from({ length: 15 }, (_, i) => b.readInt32LE(o + i * 4))
    if (!v.every((x, i) => (i % 3 === 1 ? x === 0 : x > 0 && x % 0x10000 === 0 && x <= 1024 * 4096))) continue
    const at = Array.from({ length: 5 }, (_, i) => [v[i * 3] / 4096, 0, v[i * 3 + 2] / 4096])
    const key = at.map(String)
    if (key.slice(2).every((k) => k === key[1]) && key[0] !== key[1]) out.push(at)
  }
  return out
}

export interface Plate { x: number; z: number; width: number; depth: number; y: number }

/** Les 12 rectangles de cases que le jeu rend praticables en hauteur : {x, z, largeur, profondeur, hauteur}. */
export function findPlates(b: Buffer): Plate[][] {
  const at = (o: number): Plate | null => {
    const [x, z, width, depth, value] = [b[o], b[o + 1], b[o + 2], b[o + 3], b.readUInt32LE(o + 4)]
    return x < 32 && z < 64 && (width === 1 || width === 3) && (depth === 2 || depth === 3) && value && !(value & 0xffff) && value <= 0x800000 ? { x, z, width, depth, y: value / 0x10000 } : null
  }
  const run = (o: number): number => {
    let n = 0
    while (o + n * 8 + 8 <= b.length && at(o + n * 8)) n++
    return n
  }
  const out: Plate[][] = []
  for (let o = 0; o + 96 <= b.length; o += 4) if (run(o) === 12 && (o < 8 || !run(o - 8))) out.push(Array.from({ length: 12 }, (_, i) => at(o + i * 8)!))
  return out
}

export interface StatueTables { curves: Curve[]; steps: Step[]; stages: number[]; offsets: number[][]; plates: Plate[] }

const cache = new WeakMap<NdsRom, StatueTables>()
export function readStatues(rom: NdsRom): StatueTables {
  let got = cache.get(rom)
  if (got) return got
  const modules = readGen5Modules(rom).overlays
  const one = <T>(name: string, find: (b: Buffer) => T[]): T => {
    const found = modules.flatMap(({ data }) => find(data))
    if (found.length !== 1) throw new Error(`statues de l'arène, ${name} : ${found.length} tables au lieu d'une`)
    return found[0]
  }
  got = { curves: one('courbes', findCurves), steps: one('pas', findSteps), stages: one('états', findStages), offsets: one('décalages', findOffsets), plates: one('plateaux', findPlates) }
  cache.set(rom, got)
  return got
}

/** Place (unités du monde) que la courbe donne à l'image `frame`, décalage du modèle compris. */
export function statuePoint(rom: NdsRom, curve: Curve, object: number, frame: number): number[] {
  const t = readStatues(rom)
  const b = unpacked(rom.narc(ARCHIVE)[CURVE_FILES + curve.file])
  const each = (b[4] + b[5] + b[6]) * 12
  const at = 8 + (frame % b.readUInt32LE(0)) * each + each - 12 // la translation vient après échelle et rotation
  return [0, 1, 2].map((k) => b.readFloatLE(at + k * 4) + t.offsets[object][k])
}

export interface Move extends StatueMove { riders: (Rider & { y: number })[]; y: number; pose: number }
export interface Place extends StatuePlace { y: number }

const cell = (p: number[]): { x: number; z: number; y: number } => ({ x: Math.floor(p[0] / 16), z: Math.floor(p[2] / 16), y: Math.round(p[1] / 16) })

/** Tous les trajets que les scripts peuvent ouvrir. */
export function statueMoves(rom: NdsRom): Move[] {
  const t = readStatues(rom)
  const out: Move[] = []
  for (let tier = 0; tier < TIERS; tier++)
    for (let column = 0; column < COLUMNS; column++)
      for (let dir = 0; dir < 4; dir++) {
        if (!(((statueMask(t.stages, tier, column, false) | statueMask(t.stages, tier, column, true)) >> dir) & 1)) continue
        const s = t.steps[(tier * COLUMNS + column) * 4 + dir]
        const curve = t.curves[s.player]
        const riders: Move['riders'] = []
        const ride = (i: number, actor: number): void => void riders.push({ actor, ...cell(statuePoint(rom, t.curves[i], s.object, t.curves[i].end)) })
        if (s.has1) ride(s.curve1, s.actor1)
        if (s.has1 && s.has2) ride(s.curve2, s.actor2)
        out.push({ tier, column, dir, frames: Math.abs(curve.end - curve.start), ...cell(statuePoint(rom, curve, 0, curve.end)), shake: s.shake && !(dir === 0 && tier === 2), riders, pose: curve.end })
      }
  return out
}

export interface Place { tier: number; column: number; x: number; z: number; y: number; riders: Rider[] }

/** Où se tient le joueur à chaque étage et colonne, et les Vétérans déjà déplacés (les autres restent à leur fiche). */
export function statuePlaces(moves: Move[]): Place[] {
  const first = moves.find((m) => m.tier === 0 && m.column === CENTER && m.dir === 0)!
  const back = moves.find((m) => m.tier === 1 && m.column === CENTER && m.dir === 1)!
  const out: Place[] = [{ tier: 0, column: CENTER, x: back.x, z: back.z, y: back.y, riders: [] }]
  if (!first || !back) throw new Error('statues : entrée sans trajet')
  for (let i = 0; i < out.length; i++) {
    const p = out[i]
    for (const m of moves) {
      if (m.tier !== p.tier || m.column !== p.column) continue
      const [tier, column] = statueNext(m.tier, m.column, m.dir)
      const riders = new Map(p.riders.map((r) => [r.actor, r]))
      for (const r of m.riders) riders.set(r.actor, r)
      if (!out.some((q) => q.tier === tier && q.column === column)) out.push({ tier, column, x: m.x, z: m.z, y: m.y, riders: [...riders.values()] })
    }
  }
  return out
}

/**
 * Données des ops « u_statue... » : 24 états ; nombre de trajets, puis pour chacun [étage, colonne, sens, images, x, z,
 * secousse, n, (acteur, x, z)*n] ; puis pour chaque place [étage, colonne, x, z, n, (acteur, x, z)*n].
 */
export function statueData(rom: NdsRom): number[] {
  const moves = statueMoves(rom)
  const riders = (r: Rider[]): number[] => [r.length, ...r.flatMap((q) => [q.actor, q.x, q.z])]
  return [
    ...readStatues(rom).stages,
    moves.length,
    ...moves.flatMap((m) => [m.tier, m.column, m.dir, m.frames, m.x, m.z, m.shake ? 1 : 0, ...riders(m.riders)]),
    ...statuePlaces(moves).flatMap((p) => [p.tier, p.column, p.x, p.z, ...riders(p.riders)])
  ]
}

// modèle, animation d'articulations : la statue du joueur, la plate-forme, les trois morceaux de l'autre
const PARTS = [[0x0e, 0x0f], [0, 4], [1, 5], [2, 6], [3, 7]]

// Certains morceaux partent très loin de la salle : seuls les triangles qui tiennent dans la boîte sont gardés (l'image
// vue de dessus serait sinon couverte d'un voile). Les morceaux invisibles (fumée, cri) sont retirés aussi.
export const ROOM = [[-64, 576], [-200, 1200], [-64, 1088]]
/** `poses` : d'autres images du même modèle ; un triangle n'est gardé que s'il tient dans la boîte dans toutes. */
export function cropStatue(model: DsModel, at: number[], box: number[][], poses: DsModel[] = [model]): DsModel {
  const parts = model.parts.flatMap((p, n) => {
    if (!p.alpha) return []
    const keep: number[] = []
    for (let t = 0; t * 9 < p.pos.length; t++) if (poses.every((m) => Array.from({ length: 9 }, (_, i) => m.parts[n].pos[t * 9 + i] + at[i % 3]).every((v, i) => v >= box[i % 3][0] && v <= box[i % 3][1]))) keep.push(t)
    const pick = (a: Float32Array, n: number): Float32Array => Float32Array.from(keep.flatMap((t) => Array.from(a.subarray(t * n, t * n + n))))
    return keep.length ? [{ ...p, pos: pick(p.pos, 9), uv: pick(p.uv, 6), color: pick(p.color, 9) }] : []
  })
  return { ...model, parts }
}

interface FlatMap { collision: number[]; lift: number[]; walls: number[]; elevations: number[] }

/**
 * La salle dessinée à plat : tout ce qui est au nord de la place d'entrée est montré à sa hauteur (les étages réels
 * sortiraient de l'image par le haut, et la tête du Champion passe au-dessus du couloir). Les plateaux que le jeu ajoute
 * en courant deviennent praticables. `map` : les tableaux de la carte (lus, pas modifiés).
 */
export function unysStatueFlat(rom: NdsRom, map: { width: number; collision: number[]; lift?: number[]; walls?: number[]; elevations?: number[] }): Pick<FlatMap, 'collision' | 'lift'> & Partial<FlatMap> {
  const entry = statuePlaces(statueMoves(rom))[0]
  const floor = Math.round(LIFT * entry.y * 16)
  const collision = [...map.collision]
  for (const p of readStatues(rom).plates)
    for (let i = 0; i < p.width * p.depth; i++) collision[(p.z + Math.floor(i / p.width)) * map.width + p.x + (i % p.width)] = 0
  // plus de marche ni de pont entre les têtes : leurs bords sont fermés par unysStatueEdges
  const upper = (own: number[] | undefined, level: number): number[] | undefined => own?.map((v, i) => (Math.floor(i / map.width) <= entry.z ? level : v))
  const elevations = upper(map.elevations, map.elevations?.[entry.z * map.width + entry.x] ?? 0)
  return { collision, lift: collision.map((_, i) => (Math.floor(i / map.width) <= entry.z ? floor : map.lift?.[i] ?? 0)), walls: upper(map.walls, 0), elevations }
}

/** Toutes les cases où quelqu'un se tient sur une tête : places du joueur (l'entrée d'abord), des Vétérans, du Champion. */
export function statueStands(rom: NdsRom): { x: number; z: number }[] {
  const moves = statueMoves(rom)
  const all = [...statuePlaces(moves), ...moves.flatMap((m) => m.riders)]
  return all.filter((p, i) => all.findIndex((q) => q.x === p.x && q.z === p.z) === i).map(({ x, z }) => ({ x, z }))
}

/**
 * Le décor des statues, figé : celle du joueur dans sa pose d'entrée, les autres morceaux au repos, et le dessus de sa
 * tête recopié sous chaque autre place (dans le jeu la tête vient s'y mettre : sans cela on marcherait dans le vide).
 */
export function unysStatueProps(rom: NdsRom): Gen5Instance[] {
  const files = rom.narc(ARCHIVE)
  const { offsets } = readStatues(rom)
  const models = PARTS.map(([model, anim]) => {
    const a = parseAnim(unpacked(files[anim]))
    return parseBmd(unpacked(files[model]), { pose: a?.kind === 'joint' ? a.at(0) : undefined })
  })
  const at = (i: number): [number, number, number] => offsets[i] as [number, number, number]
  const out: Gen5Instance[] = models.flatMap((m, i) => (m ? [{ model: cropStatue(m, at(i), ROOM), pos: at(i), prop: null }] : []))
  const stands = statueStands(rom)
  const first = stands[0] // l'entrée : la statue y est déjà
  const mid = [first.x * 16 + 8, statuePlaces(statueMoves(rom))[0].y * 16, first.z * 16 + 8]
  const head = models[0] && cropStatue(models[0], at(0), [[mid[0] - HEAD, mid[0] + HEAD], [mid[1] - 16, mid[1] + 8], [mid[2] - HEAD - 8, mid[2] + HEAD + 8]])
  if (!head) return out
  for (const p of stands.slice(1)) out.push({ model: head, pos: [at(0)[0] + (p.x - first.x) * 16, 0, at(0)[2] + (p.z - first.z) * 16], prop: null })
  return out
}

const SCRIPTS = 25700 * 0x10000 // adresses à nous

/** Script de reprise de la carte : après celui d'entrée, qui remet les sens ouverts de l'étage 0, et replace les Vétérans. */
export function unysStatueScripts(rom: NdsRom, origin: [number, number] = [0, 0]): { resume: number; scripts: Record<string, IrInstr[]> } {
  const data = statueData(rom)
  return { resume: ROM_BASE + SCRIPTS, scripts: { [String(SCRIPTS)]: [['u_begin', STATUE_GYM, ...origin], ['u_statueplace', ...data], ['u_statuevars', ...data], ['u_finish'], ['end']] } }
}
