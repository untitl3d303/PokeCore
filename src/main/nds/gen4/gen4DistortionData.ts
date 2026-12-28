// Données du Monde Distorsion : archive propre à la zone (plateformes, murs, sauts) et tables du module de code qui
// l'anime (ascenseurs, évènements de case, personnages), retrouvées par leur forme : des fiches {zone, adresse}.
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import type { Bounds, Spot } from '../../../shared/distortion'
import { readZoneHeaders } from './gen4Maps'

export interface Platform { kind: number; attr: Buffer; bounds: Bounds }
export interface Jump { dir: number; at: Bounds; move: Spot; facing: number; kind: number; index: number }
export interface Lift { at: Spot; path: number; dir: number; prop: number; flag: number }
export interface Fall { zone: number; x: number; z: number; flag: number }
export interface Path { to: Spot; next: number; set: number; clear: number }
export interface Cmd { kind: number; args: Buffer }
export interface DwEvent { at: Spot; cond: number; value: number; cmds: Cmd[] }
export interface DwObject { cond: number; value: number; localId: number; gfx: number; movement: number; flag: number; script: number; dir: number; at: Spot }
export interface DwProp { kind: number; at: Spot; cond: number; value: number }
export interface DwMap {
  zone: number
  offset: Spot // coin de la carte dans le monde
  platforms: Platform[]
  jumps: Jump[]
  lifts: Lift[]
  events: DwEvent[]
  objects: DwObject[]
  props: DwProp[]
  ghosts: { kind: number; at: Spot }[] // dalles et décors posés par l'archive
}
export interface Distortion {
  maps: Map<number, DwMap>
  paths: Path[]
  falls: Fall[] // trous à rochers
  code: Buffer // module du code qui anime la zone
}

const bounds = (b: Buffer, o: number): Bounds => ({
  x: b.readInt16LE(o), y: b.readInt16LE(o + 2), z: b.readInt16LE(o + 4), sx: b.readInt16LE(o + 6), sy: b.readInt16LE(o + 8), sz: b.readInt16LE(o + 10)
})

function readArchive(rom: NdsRom): Map<number, DwMap> {
  const main = rom.narc('fielddata/tornworld/tw_arc.narc')
  const attrs = rom.narc('fielddata/tornworld/tw_arc_attr.narc')
  const info = main[0]
  const maps = new Map<number, DwMap>()
  for (let k = 0; k < info.readUInt32LE(0); k++) {
    const o = 4 + k * 12
    const zone = info.readUInt32LE(o)
    const file = main[info.readUInt16LE(o + 4) + 1]
    const offset = { x: info.readInt16LE(o + 6), y: info.readInt16LE(o + 8), z: info.readInt16LE(o + 10) }
    const sizes = [4, 8, 12].map((s) => file.readUInt32LE(s))
    const records = (start: number, size: number, length: number): number[] =>
      size ? Array.from({ length: file.readUInt32LE(start) }, (_, i) => start + 4 + i * length) : []
    const platforms = records(20, sizes[0], 20).map((p) => ({ kind: file.readInt16LE(p), attr: attrs[file.readUInt16LE(p + 2)], bounds: bounds(file, p + 4) }))
    const jumps = records(20 + sizes[0], sizes[1], 40).map((p) => ({
      dir: file.readInt16LE(p + 2),
      at: bounds(file, p + 8),
      move: { x: file.readInt16LE(p + 20), y: file.readInt16LE(p + 22), z: file.readInt16LE(p + 24) },
      facing: file.readInt16LE(p + 34),
      kind: file.readInt16LE(p + 36),
      index: file.readInt16LE(p + 38)
    }))
    // après les plateformes, les sauts et la caméra : compte, déclencheurs, groupes, puis des fiches de 12 octets
    const g = 20 + sizes[0] + sizes[1] + sizes[2]
    const ghosts = Array.from({ length: file.readUInt32LE(16) ? file.readUInt32LE(g) : 0 }, (_, i) => g + 12 + i * 12).map((p) => ({
      kind: file.readUInt16LE(p + 4), at: { x: file.readInt16LE(p + 6), y: file.readInt16LE(p + 8), z: file.readInt16LE(p + 10) }
    }))
    maps.set(zone, { zone, offset, ghosts, platforms, jumps, lifts: [], events: [], objects: [], props: [] })
  }
  return maps
}

interface Code { b: Buffer; base: number }
const inside = (c: Code, p: number, size = 4): boolean => p >= c.base && p + size <= c.base + c.b.length && p % 4 === 0
const word = (c: Code, p: number): number => c.b.readUInt32LE(p - c.base)
const half = (c: Code, p: number): number => c.b.readUInt16LE(p - c.base)
const short = (c: Code, p: number): number => c.b.readInt16LE(p - c.base)

/** Adresses lues jusqu'à un zéro ; null si la liste n'en est pas une. */
function pointers(c: Code, at: number, size: number, ok: (p: number, i: number) => boolean): number[] | null {
  const out: number[] = []
  for (let p = at; inside(c, p) && out.length < 64; p += 4) {
    const v = word(c, p)
    if (!v) return out.length ? out : null
    if (!inside(c, v, size) || !ok(v, out.length)) return null
    out.push(v)
  }
  return null
}

const lift = (c: Code, p: number, i: number): boolean => half(c, p) === i && half(c, p + 10) <= 2 && word(c, p + 16) < 64
const object = (c: Code, p: number): boolean => half(c, p) <= 8 && half(c, p + 4) <= 1 && half(c, p + 8) >= 128 && half(c, p + 8) < 170

const END = 18 // dernier numéro de commande + 1

/** Commandes d'un évènement : { numéro, réglages } ; le numéro de fin clôt la liste. */
function commands(c: Code, at: number): { kind: number; ptr: number }[] | null {
  const out: { kind: number; ptr: number }[] = []
  for (let p = at; inside(c, p, 8) && out.length < 24; p += 8) {
    const [kind, ptr] = [word(c, p), word(c, p + 4)]
    if (kind === END) return out.length ? out : null
    if (kind > END || (ptr && !inside(c, ptr))) return null
    out.push({ kind, ptr })
  }
  return null
}

function events(c: Code, at: number): number[] | null {
  const out: number[] = []
  for (let p = at; inside(c, p, 16) && out.length < 64; p += 16) {
    if (half(c, p + 8) > 8 || !inside(c, word(c, p + 12), 8) || !commands(c, word(c, p + 12))) break
    out.push(p)
  }
  return out.length ? out : null
}

function props(c: Code, at: number): number[] | null {
  const out: number[] = []
  for (let p = at; inside(c, p, 16) && out.length < 16; p += 16) {
    const kind = half(c, p + 4)
    if (word(c, p) !== 0 || half(c, p + 12) > 8 || kind > 25) return null
    if (kind >= 25 || (!half(c, p + 6) && !half(c, p + 8))) return out.length ? out : null
    out.push(p)
  }
  return null
}

/** Tables {zone, adresse} du module : suites d'au moins trois zones du Monde Distorsion. */
function tables(c: Code, zones: Set<number>): [number, number][][] {
  const out: [number, number][][] = []
  for (let o = 0; o + 8 <= c.b.length; o += 4) {
    const run: [number, number][] = []
    for (let p = o; p + 8 <= c.b.length && zones.has(c.b.readUInt32LE(p)) && inside(c, c.b.readUInt32LE(p + 4)); p += 8)
      run.push([c.b.readUInt32LE(p), c.b.readUInt32LE(p + 4)])
    if (run.length < 3 || new Set(run.map(([z]) => z)).size !== run.length) continue
    out.push(run)
    o += run.length * 8 - 4
  }
  return out
}

const spot16 = (c: Code, p: number): Spot => ({ x: short(c, p), y: short(c, p + 2), z: short(c, p + 4) })

// Chemins des ascenseurs : fiches de 32 octets numérotées à partir de zéro.
function paths(c: Code, count: number): Path[] {
  const size = 32
  for (let o = 0; o + count * size <= c.b.length; o += 4) {
    let n = 0
    while (n < count && c.b.readUInt16LE(o + n * size) === n && Math.abs(c.b.readInt32LE(o + n * size + 20)) <= 0x10000 && c.b.readInt32LE(o + n * size + 16) % 0x1000 === 0) n++
    if (n < count) continue
    return Array.from({ length: count }, (_, i) => {
      const p = c.base + o + i * size
      return { next: half(c, p + 2), to: spot16(c, p + 4), set: half(c, p + 28), clear: half(c, p + 30) }
    })
  }
  throw new Error('chemins des ascenseurs introuvables')
}

// Trous à rochers : suite de fiches de 12 octets {zone, x, z, numéro de drapeau}, sur les deux derniers étages de l'énigme.
function falls(c: Code, zones: Set<number>): Fall[] {
  for (let o = 0; o + 12 <= c.b.length; o += 4) {
    const out: Fall[] = []
    for (let p = o; p + 12 <= c.b.length; p += 12) {
      const [zone, x, z, flag] = [c.b.readUInt32LE(p), c.b.readUInt16LE(p + 4), c.b.readUInt16LE(p + 6), c.b.readInt32LE(p + 8)]
      if (!zones.has(zone) || x < 16 || x > 160 || z < 16 || z > 160 || flag < -1 || flag > 32) break
      out.push({ zone, x, z, flag })
    }
    if (out.length >= 8 && new Set(out.map((f) => f.zone)).size === 2) return out
  }
  throw new Error('trous à rochers introuvables')
}

const cache = new WeakMap<NdsRom, Distortion>()

export function readDistortion(rom: NdsRom): Distortion {
  let data = cache.get(rom)
  if (data) return data
  const maps = readArchive(rom)
  const zones = new Set(readZoneHeaders(rom).filter((z) => maps.has(z.id)).map((z) => z.id))
  let code: Code | null = null
  let found: [number, number][][] = []
  for (let k = 0; k < overlayCount(rom) && !code; k++) {
    const c = { b: readOverlay(rom, k), base: overlayAddress(rom, k) }
    const t = tables(c, zones)
    if (t.length >= 3) [code, found] = [c, t]
  }
  if (!code) throw new Error('module du Monde Distorsion introuvable')
  const c: Code = code
  let lifts = 0
  for (const table of found) {
    const all = (f: (p: number) => unknown): boolean => table.every(([, p]) => f(p))
    if (all((p) => pointers(c, p, 24, (v, i) => lift(c, v, i)))) {
      for (const [zone, at] of table) {
        maps.get(zone)!.lifts = pointers(c, at, 24, (v, i) => lift(c, v, i))!.map((p) => ({ at: spot16(c, p + 2), path: half(c, p + 8), dir: half(c, p + 10), prop: word(c, p + 16), flag: word(c, p + 20) }))
        lifts = Math.max(lifts, ...maps.get(zone)!.lifts.map((l) => l.path + 1))
      }
    } else if (all((p) => pointers(c, p, 40, (v) => object(c, v)))) {
      for (const [zone, at] of table)
        maps.get(zone)!.objects = pointers(c, at, 40, (v) => object(c, v))!.map((p) => ({
          cond: half(c, p), value: half(c, p + 2), localId: half(c, p + 8), gfx: half(c, p + 10), movement: half(c, p + 12),
          flag: half(c, p + 16), script: half(c, p + 18), dir: short(c, p + 20),
          // x et z dans la fiche du personnage, hauteur en fin de fiche (16 par case, virgule fixe)
          at: { x: half(c, p + 32), z: half(c, p + 34), y: c.b.readInt32LE(p + 36 - c.base) >> 16 }
        }))
    } else if (all((p) => events(c, p))) {
      for (const [zone, at] of table)
        maps.get(zone)!.events = events(c, at)!.map((p) => ({
          at: { x: short(c, p), y: short(c, p + 2), z: c.b.readInt32LE(p + 4 - c.base) },
          cond: half(c, p + 8),
          value: half(c, p + 10),
          cmds: commands(c, word(c, p + 12))!.map((k) => ({ kind: k.kind, args: k.ptr ? c.b.subarray(k.ptr - c.base, k.ptr - c.base + 40) : Buffer.alloc(0) }))
        }))
    } else if (all((p) => props(c, p))) {
      for (const [zone, at] of table)
        maps.get(zone)!.props = props(c, at)!.map((p) => ({ kind: half(c, p + 4), at: spot16(c, p + 6), cond: half(c, p + 12), value: half(c, p + 14) }))
    }
  }
  cache.set(rom, (data = { maps, paths: paths(c, lifts), falls: falls(c, zones), code: c.b }))
  return data
}
