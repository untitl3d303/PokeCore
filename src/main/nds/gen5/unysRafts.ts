// Nénuphars géants de la 8e arène (zone 473) : onze plateaux en croix flottent ; poussé depuis une case de trajet, celui qui
// est deux cases devant emporte le joueur, et pousse celui qu'il heurte. Dans le jeu le code s'en charge sans script : la
// table des trajets et les deux jeux de départs se retrouvent dans les modules de code par leur forme.
import { parseBmd } from '../../../shared/ds3d/mdl0'
import type { CoordEvent } from '../../../shared/mapEvents'
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysLook } from '../../../shared/unysLooks'
import { encodeRafts, RAFT_COUNT, RAFT_DIR, RAFT_STEP, raftPush, raftStep, type RaftState, type RaftTable } from '../../../shared/unysRunRafts'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Events } from './gen5Events'
import { unysFrame, unysZones, type UnysMap } from './unysMap'
import { drawActorModel } from './unysModels'

export { RAFT_SHORTCUT, RAFT_VARS } from '../../../shared/unysRunRafts'
export const RAFT_GYM = 473
export const RAFT_FIRST = 220 // numéro d'habitant du premier plateau
export const RAFT_LOOK = unysLook(60002) // apparence à nous
const SCRIPTS = 25600 * 0x10000
const MODELS = 'a/2/7/6'
const PAD = 0 // modèle du nénuphar ; les suivants sont les éclaboussures
const RIDES = 37
const DIRS: Dir[] = ['up', 'down', 'left', 'right']

export interface RaftRide {
  x: number
  z: number
  dir: number
  length: number
}
type Cell = { x: number; z: number }
export interface Rafts {
  rides: RaftRide[]
  start: Cell[]
  shortcut: Cell[]
}

/** Suites maximales d'enregistrements d'une taille, lus aux adresses multiples de 4. */
function runs<T>(data: Buffer, size: number, read: (o: number) => T | null): T[][] {
  const out: T[][] = []
  for (let o = 0; o + size <= data.length; o += 4) {
    const run: T[] = []
    for (let r = read(o); r; r = o + (run.length + 1) * size <= data.length ? read(o + run.length * size) : null) run.push(r)
    if (run.length < RAFT_COUNT) continue
    out.push(run)
    o += run.length * size - 4
  }
  return out
}

/** 37 trajets {x, z, sens, longueur} et, dans le même module, 22 positions VecFx32 de centres de case (deux fois 11). */
export function findRafts(data: Buffer): Rafts[] {
  const rides = runs<RaftRide>(data, 4, (o) => {
    const [x, z, dir, length] = data.subarray(o, o + 4)
    return x > 0 && x < 32 && z > 0 && z < 96 && dir < 4 && length >= 3 && length < 96 ? { x, z, dir, length } : null
  }).filter((r) => r.length === RIDES)
  if (!rides.length) return []
  const centre = (v: number): boolean => v > 0 && v < 96 << 16 && (v & 0xffff) === 0x8000 // milieu d'une case de 16
  const spots = runs<Cell>(data, 12, (o) => {
    const [x, y, z] = [0, 4, 8].map((k) => data.readInt32LE(o + k))
    return y === 0 && centre(x) && centre(z) ? { x: x >> 16, z: z >> 16 } : null
  }).filter((r) => r.length === 2 * RAFT_COUNT)
  return rides.flatMap((r) => spots.map((s) => ({ rides: r, start: s.slice(0, RAFT_COUNT), shortcut: s.slice(RAFT_COUNT) })))
}

const cache = new WeakMap<NdsRom, Rafts>()
export function readRafts(rom: NdsRom): Rafts {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap(({ data }) => findRafts(data))
  if (found.length !== 1) throw new Error(`nénuphars de l'arène : ${found.length} tables au lieu d'une`)
  cache.set(rom, (got = found[0]))
  return got
}

/** Toutes les cases où un centre de plateau peut se trouver (un peu large). */
function centres(t: Omit<RaftTable, 'ground'>): Set<number> {
  const out = new Set([...t.start, ...t.shortcut])
  for (let size = 0; size !== out.size; ) {
    size = out.size
    for (const r of t.rides) {
      const d = RAFT_STEP[r.dir]
      const from = r.spot + 2 * d
      if (!out.has(from)) continue
      out.add(from + d * (r.length - 3))
      for (let i = 3; i < r.length; i++) if (out.has(from + d * i)) out.add(from + d * (i - 3))
    }
  }
  return out
}

/** La table telle que la suivent les scripts, et le sol libre (ni mur, ni eau, ni habitant) qu'un plateau peut toucher. */
export function raftTable(rom: NdsRom, map: UnysMap): RaftTable & { centres: Set<number>; free: Set<number> } {
  const f = unysFrame(rom, RAFT_GYM, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const got = readRafts(rom)
  const cell = (c: Cell): number => c.x + c.z * 128
  const base = { rides: got.rides.map((r) => ({ spot: cell(r), dir: r.dir, length: r.length })), start: got.start.map(cell), shortcut: got.shortcut.map(cell) }
  const free = new Set<number>()
  map.collision.forEach((c, i) => {
    if (c === 0 || c === 3) free.add(cell({ x: (i % map.width) + ox, z: Math.floor(i / map.width) + oz }))
  })
  for (const n of readGen5Events(rom, unysZones(rom)[RAFT_GYM]).npcs) if (!n.pos.rail) free.delete(cell({ x: n.pos.x, z: n.pos.z }))
  const at = centres(base)
  const ground = new Set([...at].flatMap((c) => RAFT_STEP.map((d) => c + 2 * d)).filter((c) => free.has(c)))
  return { ...base, ground, centres: at, free }
}

/** Plus court chemin (en trajets et pas de plateau) d'une case à une autre ; les poussées, dans l'ordre. */
export function raftSolve(t: RaftTable & { free: Set<number> }, from: number, to: number, rafts = t.start): { at: number; dir: number; ride?: number }[] | null {
  const area = new Map<number, number[]>() // sol : toutes les cases atteintes à pied depuis une case
  const walk = (start: number): number[] => {
    let got = area.get(start)
    if (got) return got
    got = [start]
    const seen = new Set(got)
    for (const c of got) for (const d of RAFT_STEP) if (t.free.has(c + d) && !seen.has(c + d)) (seen.add(c + d), got.push(c + d))
    for (const c of got) area.set(c, got)
    return got
  }
  type Node = { s: RaftState; way: { at: number; dir: number; ride?: number }[] }
  const first: RaftState = { at: from, rafts }
  const queue: Node[] = [{ s: first, way: [] }]
  const seen = new Set<string>()
  for (const { s, way } of queue) {
    const onRaft = s.rafts.includes(s.at)
    const here = onRaft ? [s.at] : walk(s.at)
    if (here.includes(to)) return way
    for (const at of here)
      for (let dir = 0; dir < 4; dir++) {
        if (!onRaft && !t.rides.some((r) => r.spot === at && r.dir === dir)) continue
        const got = raftPush(t, { at, rafts: s.rafts }, dir)
        if (!got) continue
        // après le raccourci tout est figé : les positions restent celles de l'état
        const next = { at: got.at, rafts: got.rafts }
        const k = `${next.rafts.includes(next.at) ? next.at : Math.min(...walk(next.at))}:${[...next.rafts].sort((a, b) => a - b).join()}`
        if (seen.has(k)) continue
        seen.add(k)
        queue.push({ s: next, way: [...way, { at, dir, ride: got.ride?.index }] })
      }
    if (queue.length > 500000) break
  }
  return null
}

const sheets = new WeakMap<NdsRom, SpriteSheet | null>()
/** La croix vue de dessus, qui pend de 32 pixels sous l'habitant du bras du haut (elle couvre les trois cases). */
export function unysRaftSheet(rom: NdsRom): SpriteSheet | null {
  let got = sheets.get(rom)
  if (got === undefined) {
    const model = parseBmd(unpacked(rom.narc(MODELS)[PAD]))
    const top = model ? Math.max(...model.parts.flatMap((p) => Array.from(p.pos).filter((_, i) => i % 3 === 1))) : 0
    // le dessin se fait comme depuis le bras du bas : centre une case plus haut, dessus du plateau à ras de l'eau
    const sheet = model ? drawActorModel(model, { x: 0, y: -top, z: -16 }) : null
    sheets.set(rom, (got = sheet && { ...sheet, drop: 32 }))
  }
  return got
}

export interface UnysRafts {
  objects: ObjectEvent[]
  sprites: Record<number, SpriteSheet>
  coords: CoordEvent[]
  scripts: Record<string, IrInstr[]>
  resume: number // remet les plateaux à leur place (à l'entrée, après un combat)
}

export function unysRafts(rom: NdsRom, map: UnysMap): UnysRafts {
  const f = unysFrame(rom, RAFT_GYM, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const begin: IrInstr = ['u_begin', RAFT_GYM, ox, oz]
  const t = raftTable(rom, map)
  const args = [RAFT_FIRST, ...encodeRafts(t)]
  const xy = (cell: number): { x: number; y: number } => ({ x: (cell % 128) - ox, y: Math.floor(cell / 128) - oz })
  const sheet = unysRaftSheet(rom)
  const [common, placed] = [SCRIPTS + 4, SCRIPTS + 5]
  const scripts: Record<string, IrInstr[]> = {
    [String(common)]: [['lockall'], ['u_raft', ...args], ['releaseall'], ['u_finish'], ['end']],
    [String(placed)]: [begin, ['u_raftreset', ...map.warps.flatMap((w) => [w.x, w.y])], ['u_raftplace', ...args], ['u_finish'], ['end']]
  }
  DIRS.forEach((_, d) => (scripts[String(SCRIPTS + d)] = [begin, ['setvar', RAFT_DIR, d], ['goto', ROM_BASE + common]]))
  const coords = new Map<string, CoordEvent>()
  const push = (cell: number, d: number): void => {
    coords.set(`${cell}:${d}`, { ...xy(cell), trigger: 0, value: 0, script: ROM_BASE + SCRIPTS + d, push: DIRS[d] })
  }
  for (const r of t.rides) push(r.spot, r.dir)
  for (const c of t.centres)
    RAFT_STEP.forEach((step, d) => {
      if (t.free.has(c)) return // la liste des centres est large : sur le sol, aucune case ne doit retenir le joueur
      if (t.ground.has(c + 2 * step) || t.centres.has(c + 3 * step) || t.rides.some((r) => r.spot === c + step && r.dir === d)) push(c, d)
    })
  const objects: ObjectEvent[] = t.start.map((c, i) => {
    const { x, y } = xy(c)
    return { localId: RAFT_FIRST + i, graphicsId: RAFT_LOOK, x, y: y - 1, trainer: false, sight: 0, script: 0, movement: 8, range: 0, flag: 0 }
  })
  return { objects, sprites: sheet ? { [RAFT_LOOK]: sheet } : {}, coords: [...coords.values()], scripts, resume: ROM_BASE + placed }
}

export { raftStep }
