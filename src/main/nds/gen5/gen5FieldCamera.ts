// Réglages de la caméra d'exploration d'une zone de 5e génération : fiche de base, bornes, endroits où elle change et
// caméras des rails. Le calcul de la vue est dans shared/ds3d/fieldCamera.
import type { FieldArea, FieldBound, FieldCameraData, FieldPose } from '../../../shared/ds3d/fieldCamera'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { at } from './gen5RailCells'
import { readGen5RailFile, readGen5RailLines } from './gen5RailFile'
import { readGen5RailZones } from './gen5Rails'
import { whiteZone } from './gen5Version'
import { readGen5Zones } from './gen5Zones'

const ZONES = 'a/0/1/2'
const ZONE_SIZE = 48
const SETUPS = 'a/0/5/9'
const SETUP_SIZE = 0x2c
const BOUNDS = 'a/1/0/9'
const BOUND_SIZE = 24
const AREAS = 'a/1/5/6' // lieux à cases
const RAIL_AREAS = 'a/0/7/9' // lieux à rails
const RAIL_HEADERS = 'a/1/1/0'
const AREA_SIZE = 72
const ASSIGNED = 9
const NONE = 0xffff
const FX = 4096

function readSetup(rom: NdsRom, id: number): FieldCameraData['setup'] {
  const b = rom.narc(SETUPS)[0]
  const o = id * SETUP_SIZE
  if (o + SETUP_SIZE > b.length) throw new Error(`caméra absente : ${id}`)
  return {
    distance: b.readInt32LE(o),
    pitch: b.readUInt32LE(o + 4),
    yaw: b.readUInt32LE(o + 8),
    fov: b.readUInt16LE(o + 18),
    near: b.readInt32LE(o + 20) / FX,
    far: b.readInt32LE(o + 24) / FX,
    follow: b.readUInt32LE(o + 28) !== 0,
    wBuffer: b[o + 17] !== 0,
    target: [b.readInt32LE(o + 32) / FX, b.readInt32LE(o + 36) / FX, b.readInt32LE(o + 40) / FX]
  }
}

/** Fiches de 24 octets : genre (1 rectangle dedans, 2 disque dedans, 3 rectangle dehors), puis cible (0) ou œil (1). */
function readBounds(rom: NdsRom, id: number): FieldBound[] {
  if (id === NONE) return []
  const b = rom.narc(BOUNDS)[id]
  const count = b.readUInt32LE(0)
  if (4 + count * BOUND_SIZE > b.length) throw new Error(`bornes de caméra illisibles : ${id}`)
  return Array.from({ length: count }, (_, i): FieldBound[] => {
    const o = 4 + i * BOUND_SIZE
    const i32 = (k: number): number => b.readInt32LE(o + k)
    const kind = b.readUInt32LE(o)
    const eye = b.readUInt32LE(o + 4) === 1
    // rectangles en unités entières, disque en 4096e
    if (kind === 1) return [{ shape: 'rect', eye, x0: i32(8), x1: i32(12), z0: i32(16), z1: i32(20) }]
    if (kind === 2)
      return [{ shape: 'circle', eye, x: i32(8) / FX, z: i32(12) / FX, radius: i32(16) / FX, from: b.readUInt16LE(o + 20), to: b.readUInt16LE(o + 22) }]
    // le type partagé n'a pas de « rectangle dehors » : absent des fichiers de la ROM (contrôlé par le test)
    if (kind === 0) return []
    throw new Error(`borne de caméra de genre ${kind} pas encore lue : ${id}`)
  }).flat()
}

/**
 * Endroits d'un fichier. Fonction « stay » (octet 66) : 0 disque qui vise son centre, 2 à 4 angles et distance seuls,
 * 5 à 7 avec décalage et champ. 1 (œil et cible fixes) n'existe pas dans le type partagé.
 */
function readAreas(b: Buffer): FieldArea[] {
  if (b.length % AREA_SIZE) throw new Error(`endroits de caméra illisibles : ${b.length} octets`)
  return Array.from({ length: b.length / AREA_SIZE }, (_, i): FieldArea => {
    const o = i * AREA_SIZE
    const u16 = (k: number): number => b.readUInt16LE(o + k)
    const i32 = (k: number): number => b.readInt32LE(o + k)
    const fx = (k: number): number => i32(k) / FX
    const stay = u16(66)
    if (u16(64) === 0) {
      if (stay !== 0) throw new Error(`disque de caméra de fonction ${stay} pas encore lu`)
      return { shape: 'ring', from: i32(0), to: i32(4), r0: fx(8), r1: fx(12), x: fx(16), y: fx(20), z: fx(24), pitch: i32(28), distance: fx(32) }
    }
    const full = stay >= 5
    const pose = (angles: number, shift: number, fov: number): FieldPose => ({
      pitch: u16(angles),
      yaw: u16(angles + 2),
      distance: fx(angles + 4),
      shift: full ? [fx(shift), fx(shift + 4), fx(shift + 8)] : null,
      fov: full ? u16(fov) : null
    })
    const thin = u16(4) === 1 // largeur 1 : les tailles sont décalées et le fondu va d'ouest en est
    return {
      shape: 'rect',
      x: u16(0),
      z: u16(2),
      w: thin ? u16(8) : u16(4),
      h: thin ? u16(6) : u16(8),
      along: thin ? 'x' : 'z',
      start: pose(12, 32, 56),
      end: pose(20, 44, 58)
    }
  })
}

/**
 * Suites de 9 mots de 16 bits (zone sur 11 bits, fichier sur 5) : zones existantes toutes différentes, fichiers
 * existants et tous employés.
 */
export function findAreaTables(code: Buffer, zones: number, files: number): Map<number, number>[] {
  const out: Map<number, number>[] = []
  for (let at = 0; at + ASSIGNED * 2 <= code.length; at += 2) {
    const table = new Map<number, number>()
    for (let i = 0; i < ASSIGNED; i++) {
      const v = code.readUInt16LE(at + i * 2)
      if ((v & 0x7ff) >= zones || v >> 11 >= files || table.has(v & 0x7ff)) break
      table.set(v & 0x7ff, v >> 11)
    }
    if (table.size === ASSIGNED && new Set(table.values()).size === files) out.push(table)
  }
  return out
}

const cache = new WeakMap<NdsRom, Map<number, number>>()

/** Zone -> fichier d'endroits de caméra (lieux à cases). */
export function readGen5AreaZones(rom: NdsRom): Map<number, number> {
  let table = cache.get(rom)
  if (table) return table
  const zones = rom.narc(ZONES)[0].length / ZONE_SIZE
  const files = rom.narc(AREAS).length
  const hits = findAreaTables(readArm9(rom), zones, files)
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findAreaTables(readOverlay(rom, i), zones, files))
  if (hits.length !== 1) throw new Error(`table des caméras par zone : ${hits.length} candidates au lieu d'une`)
  cache.set(rom, (table = hits[0]))
  return table
}

/** Milieu d'une ligne, tous les demi-pas de case environ, bouts compris. */
function path(f: ReturnType<typeof readGen5RailLines>, l: ReturnType<typeof readGen5RailLines>['lines'][number]): number[] {
  if (!l.length) return [...f.points[l.from], ...f.points[l.to]]
  const n = l.length * 2
  return Array.from({ length: n + 1 }, (_, i) => at(f, l, (i / n) * l.length, 0).pos).flat()
}

function readRails(rom: NdsRom, rail: number): NonNullable<FieldCameraData['rails']> {
  const { points, cameras } = readGen5RailFile(rom, rail)
  const f = readGen5RailLines(rom, rail)
  const known = (n: number): number => (n < cameras.length ? n : -1)
  return {
    cameras,
    lines: f.lines.map((l) => ({ camera: known(l.camera), from: known(points[l.from].camera), to: known(points[l.to].camera), path: path(f, l), key: l.dir, half: l.width * 8 }))
  }
}

export function readGen5FieldCamera(rom: NdsRom, zone: number): FieldCameraData {
  const id = whiteZone(zone)
  const z = readGen5Zones(rom)[id]
  if (!z) throw new Error(`zone absente : ${zone}`)
  const rail = readGen5RailZones(rom).find((r) => r.zone === id)?.rail
  const file = rail === undefined ? readGen5AreaZones(rom).get(id) : rom.narc(RAIL_HEADERS)[rail].readUInt16LE(2)
  return {
    setup: readSetup(rom, z.camera),
    bounds: readBounds(rom, rom.narc(ZONES)[0].readUInt16LE(id * ZONE_SIZE + 32)),
    areas: file === undefined || file === NONE ? [] : readAreas(rom.narc(rail === undefined ? AREAS : RAIL_AREAS)[file]),
    rails: rail === undefined ? null : readRails(rom, rail)
  }
}
