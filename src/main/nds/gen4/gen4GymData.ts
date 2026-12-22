// Données des mécanismes d'arène : évènements de la zone et tables du module de code des arènes, retrouvées
// par leur forme (jamais par adresse).
import type { GymData } from '../../../shared/sinnohGym'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readEvents, type Person } from './gen4Events'
import { blockAltitude, readPlates, tileHeights } from './gen4Heights'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { readZone } from './gen4Zone'

export interface GymTables {
  clock: string[]
  fountain: string
  jumps: ([number, number, boolean] | null)[]
  floors: string[]
  platforms: Extract<GymData, { kind: 'canalave' }>['platforms']
  veil: string
  bags: [number, number][]
  tires: [number, number][]
  rooms: { regions: [number, number, number, number][]; states: number[][] }[]
}

const PLATFORMS = 24
const REGIONS = [12, 18, 40]
const PER_STATE = [6, 11, 14]
const text = (b: Buffer): string => Array.from(b).join('')
const bits = (b: Buffer): boolean => b.every((v) => v <= 1)

function find(code: Buffer, step: number, size: number, ok: (p: number) => boolean, last = false): number {
  let found = -1
  for (let p = 0; p + size <= code.length; p += step) {
    if (ok(p)) found = p
    if (found >= 0 && !last) break
  }
  return found
}

/** Suites de couples (x, y) en u32, x croissant : les sacs puis les piles de pneus. */
function cellLists(code: Buffer): [number, number][][] {
  const lists: [number, number][][] = []
  for (let p = 0; p + 8 <= code.length; p += 4) {
    const list: [number, number][] = []
    let prev = -1
    for (let q = p; q + 8 <= code.length; q += 8) {
      const x = code.readUInt32LE(q)
      const y = code.readUInt32LE(q + 4)
      if (x < 1 || x > 31 || y < 2 || y > 33 || x < prev) break
      list.push([x, y - 2]) // les objets sont posés deux lignes plus haut que leur fiche
      prev = x
    }
    if (list.length < 9) continue
    lists.push(list)
    p += list.length * 8 - 4
  }
  return lists
}

/** Toutes les tables d'un module ; null si ce n'est pas celui des arènes. */
export function findGymTables(code: Buffer, base: number): GymTables | null {
  // plateformes : 24 fiches de 16 octets (modèle, deux positions x/hauteur/y, deux étages, départ)
  const record = (p: number): boolean => {
    const b = code.subarray(p + 4, p + 14)
    return b[0] < 32 && b[2] < 32 && b[3] < 32 && b[5] < 32 && b[1] <= 40 && b[4] <= 40 && b[6] < 4 && b[7] < 4 && b[8] <= 1 && b[9] === 0
  }
  const at = find(code, 4, PLATFORMS * 16, (p) => {
    for (let k = 0; k < PLATFORMS; k++) if (!record(p + k * 16)) return false
    return true
  })
  if (at < 0) return null
  const platforms: GymTables['platforms'] = Array.from({ length: PLATFORMS }, (_, k) => {
    const b = code.subarray(at + k * 16 + 4, at + k * 16 + 14)
    return { a: [b[0], b[2], b[6]], b: [b[3], b[5], b[7]], inB: !!b[8] }
  })
  // horloge (5 cadrans de 13 x 13) puis les quatre étages de 32 x 32
  const clockAt = at + PLATFORMS * 16
  const floorsAt = clockAt + 845
  const clock = Array.from({ length: 5 }, (_, k) => text(code.subarray(clockAt + k * 169, clockAt + k * 169 + 169)))
  const floors = Array.from({ length: 4 }, (_, k) => text(code.subarray(floorsAt + k * 1024, floorsAt + (k + 1) * 1024)))
  // fontaine : 5 lignes de 21 octets, la seule suite de 0/1 de cette longueur exacte
  const fount = find(code, 1, 107, (p) => code[p] > 1 && code[p + 106] > 1 && bits(code.subarray(p + 1, p + 106)))
  // sacs : table 32 x 32 de valeurs 0 à 5, entourée de murs
  // (la bordure de murs se prolonge avant la table : on prend le dernier départ possible)
  const veilAt = find(code, 4, 1024, (p) => {
    const t = code.subarray(p, p + 1024)
    return t.subarray(0, 224).every((v) => v === 1) && t.subarray(896).every((v) => v === 1) && t.every((v) => v <= 5) && [0, 4].every((v) => t.includes(v))
  }, true)
  const lists = cellLists(code)
  // Rivamar : fiche par salle (nombre de zones fermées, quatre pointeurs de listes), puis les rectangles
  const stateAt = find(code, 4, 60, (p) => PER_STATE.every((n, r) => code.readUInt32LE(p + r * 20) === n && [1, 2, 3, 4].every((k) => code.readUInt32LE(p + r * 20 + k * 4) - base < code.length)))
  const quad = (p: number): boolean => {
    const [x, y, w, h] = code.subarray(p, p + 4)
    return x > 0 && x < 32 && y > 0 && y < 32 && w > 0 && h > 0 && w <= 5 && h <= 5 && (w === 1 || h === 1)
  }
  const regions = REGIONS.map((n) => {
    const p = find(code, 1, n * 4, (q) => {
      for (let k = 0; k < n; k++) if (!quad(q + k * 4)) return false
      return !quad(q + n * 4) && (q < 4 || !quad(q - 4))
    })
    return p < 0 ? [] : Array.from({ length: n }, (_, k) => Array.from(code.subarray(p + k * 4, p + k * 4 + 4)) as [number, number, number, number])
  })
  // sauts sur l'aiguille : un premier état « aucun » puis quatre (x, y, sens)
  const jumpAt = find(code, 4, 40, (p) => code.readUInt32LE(p) === 0xffffffff && [1, 2, 3, 4].every((k) => {
    const q = p + k * 8
    const [x, y] = [code.readUInt16LE(q), code.readUInt16LE(q + 2)]
    return x > 0 && x < 32 && y > 0 && y < 32 && code.readUInt32LE(q + 4) <= 1
  }))
  if (fount < 0 || veilAt < 0 || stateAt < 0 || jumpAt < 0 || lists.length < 2 || regions.some((r) => !r.length)) return null
  const rooms = PER_STATE.map((n, r) => ({
    regions: regions[r],
    states: [1, 2, 3, 4].map((k) => Array.from(code.subarray(code.readUInt32LE(stateAt + r * 20 + k * 4) - base).subarray(0, n)))
  }))
  const jumps: GymTables['jumps'] = [null]
  for (let k = 1; k <= 4; k++) jumps.push([code.readUInt16LE(jumpAt + k * 8), code.readUInt16LE(jumpAt + k * 8 + 2), !!code.readUInt32LE(jumpAt + k * 8 + 4)])
  return { clock, fountain: text(code.subarray(fount + 1, fount + 106)), jumps, floors, platforms, veil: text(code.subarray(veilAt, veilAt + 1024)), bags: lists[0], tires: lists[1], rooms }
}

const cache = new WeakMap<NdsRom, GymTables | null>()

export function gymTables(rom: NdsRom): GymTables | null {
  let found = cache.get(rom)
  if (found !== undefined) return found
  found = null
  const header = rom.read(0, 0x60)
  for (let k = 0; k < overlayCount(rom) && !found; k++) {
    const base = rom.read(header.readUInt32LE(0x50) + k * 32, 32).readUInt32LE(4)
    found = findGymTables(readOverlay(rom, k), base)
  }
  cache.set(rom, found)
  return found
}

/** Étage d'un personnage de Joliberges : les étages sont espacés de dix cases de haut. */
export const personFloor = (p: Person): number => Math.max(0, Math.min(3, Math.round(p.y / 65536 / 10)))

/** Mécanisme de la zone ; undefined hors des arènes. */
export function gymData(rom: NdsRom, zone: number): GymData | undefined {
  const header = readZoneHeaders(rom)[zone]
  const m = /^C0([245678])GYM010([1-3])$/.exec(header?.name ?? '')
  if (!m) return undefined
  const [, city, room] = m
  const area = readZone(rom, header)
  const events = readEvents(rom, header.events)
  const local = (p: { x: number; z: number }): [number, number] => [p.x - area.originX, p.z - area.originZ]
  if (city === '5') {
    if (room !== '2' && room !== '3') return undefined // salles de dresseurs : la sortie du fond change à chaque visite
    return { kind: 'hearthome', doors: events.doors.map(local).filter(([, y]) => y === 2) }
  }
  if (city === '6') {
    // le script du déclencheur dit la couleur : bleu (eau haute), vert (moyenne), jaune (basse)
    const first = Math.min(...events.triggers.map((t) => t.script))
    const matrix = readMatrix(rom, header.matrix)
    const heights = area.tiles.map((_, i) => {
      const X = area.originX + (i % area.width)
      const Z = area.originZ + Math.floor(i / area.width)
      const block = (Z >> 5) * matrix.width + (X >> 5)
      if (!area.tiles[i]) return 0
      const h = tileHeights(readPlates(rom, matrix.lands[block]), X & 31, Z & 31)
      return Math.round(Math.min(...h) + blockAltitude(matrix.altitudes?.[block]))
    })
    return { kind: 'pastoria', buttons: events.triggers.map((t) => [...local(t), Math.max(0, 2 - (t.script - first))]), heights, kinds: area.tiles.map((c) => c?.kind ?? 0) }
  }
  const t = gymTables(rom)
  if (!t) return undefined
  if (room !== '1' && city !== '8') return undefined
  if (city === '2') return { kind: 'canalave', floors: t.floors, platforms: t.platforms, people: events.people.map((p) => [p.id, personFloor(p)]) }
  if (city === '4') return { kind: 'eterna', clock: t.clock, fountain: t.fountain, jumps: t.jumps }
  if (city === '7') return { kind: 'veilstone', table: t.veil, bags: t.bags, tires: t.tires }
  const r = Number(room) - 1
  const south = Math.max(...events.doors.map((d) => local(d)[1]))
  return { kind: 'sunyshore', room: r, entrance: south, ...t.rooms[r] }
}
