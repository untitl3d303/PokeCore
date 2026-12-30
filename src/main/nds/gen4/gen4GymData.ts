// Données des mécanismes d'arène : évènements de la zone et tables du module de code des arènes, retrouvées
// par leur forme (jamais par adresse).
import { GYM_GATES, type GymData, type GymGear, type GymMechanism, type GymSwitch } from '../../../shared/sinnohGym'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { zoneCamera } from './gen4Ambience'
import { landScene } from './gen4Area'
import { readEvents, type Person } from './gen4Events'
import { buttonSpecs, swingSpecs } from './gen4GymAnim'
import { BUILD, EFFECTS, flatPiece, gymArt, gymModel, modelNamed, spinX, spinY, type Frame, type PieceSpec } from './gen4GymArt'
import { clueCells, gymLamp } from './gen4GymLamp'
import { blockAltitude, heightsAt, readPlates, tileHeights } from './gen4Heights'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { readZone, zoneBlocks } from './gen4Zone'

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
  times: [number, number][]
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
    return { a: [b[0], b[2], b[6]], b: [b[3], b[5], b[7]], inB: !!b[8], model: code.readUInt32LE(at + k * 16) }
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
  // heures de l'horloge : cinq couples (heure, minute) ronds ; le dernier départ possible
  const timeAt = find(code, 4, 20, (p) => [0, 1, 2, 3, 4].every((k) => {
    const [h, m] = [code.readUInt16LE(p + k * 4), code.readUInt16LE(p + k * 4 + 2)]
    return h < 12 && m > 0 && m < 60 && m % 5 === 0
  }))
  const times: [number, number][] = timeAt < 0 ? [] : [0, 1, 2, 3, 4].map((k) => [code.readUInt16LE(timeAt + k * 4), code.readUInt16LE(timeAt + k * 4 + 2)])
  if (fount < 0 || veilAt < 0 || stateAt < 0 || jumpAt < 0 || lists.length < 2 || regions.some((r) => !r.length)) return null
  const rooms = PER_STATE.map((n, r) => ({
    regions: regions[r],
    states: [1, 2, 3, 4].map((k) => Array.from(code.subarray(code.readUInt32LE(stateAt + r * 20 + k * 4) - base).subarray(0, n)))
  }))
  const jumps: GymTables['jumps'] = [null]
  for (let k = 1; k <= 4; k++) jumps.push([code.readUInt16LE(jumpAt + k * 8), code.readUInt16LE(jumpAt + k * 8 + 2), !!code.readUInt32LE(jumpAt + k * 8 + 4)])
  return { clock, fountain: text(code.subarray(fount + 1, fount + 106)), jumps, floors, platforms, veil: text(code.subarray(veilAt, veilAt + 1024)), bags: lists[0], tires: lists[1], rooms, times }
}

const cache = new WeakMap<NdsRom, GymTables | null>()
const gearCache = new WeakMap<NdsRom, number[][][]>()

function gearsOf(rom: NdsRom, room: number): GymGear[] {
  let lists = gearCache.get(rom)
  if (!lists) {
    lists = []
    const ids = GEARS.map((n) => modelNamed(rom, BUILD, n)).filter((n) => n >= 0)
    for (let k = 0; k < overlayCount(rom) && lists.length < 3; k++) lists = findGears(readOverlay(rom, k), ids)
    gearCache.set(rom, lists)
  }
  return (lists[room] ?? []).map(([model, x, y, z, bits]) => {
    const vertical = !!(bits & 8)
    return { piece: `gear${model}${vertical ? 'v' : ''}`, x, y, z, turn: bits & 3, reverse: !!(bits & 4), vertical }
  })
}

/** Boutons de Rivamar : posés dans le terrain, au milieu des roues ; la roue dessinée par-dessus les cacherait. */
function switchesOf(rom: NdsRom, zone: number): GymSwitch[] {
  const header = readZoneHeaders(rom)[zone]
  const { originX, originZ } = readZone(rom, header)
  return zoneBlocks(readMatrix(rom, header.matrix), zone).flatMap((b) =>
    landScene(rom, b.land, header.area).flatMap((p) =>
      p.prop === undefined || !p.model.name.startsWith('gym_switch')
        ? []
        : [{ piece: `switch${p.prop}`, x: (b.x * 32 + 16 - originX) * 16 + p.pos[0], z: (b.z * 32 + 16 - originZ) * 16 + p.pos[2], h: p.pos[1] }]
    )
  )
}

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

/** Roues de Rivamar : trois suites de fiches de 8 octets (modèle, x, y, z, départ, sens, dressée) qui désignent les modèles. */
export function findGears(code: Buffer, ids: number[]): number[][][] {
  const gear = (p: number): boolean => p >= 0 && p + 8 <= code.length && ids.includes(code.readUInt32LE(p)) && code[p + 4] < 32 && code[p + 5] < 8 && code[p + 6] < 32 && code[p + 7] < 16
  const lists: number[][][] = []
  for (let p = 0; p + 8 <= code.length; p += 4) {
    if (!gear(p) || gear(p - 8)) continue
    let n = 0
    while (gear(p + n * 8)) n++
    if (n >= 3) lists.push(Array.from({ length: n }, (_, k) => [code.readUInt32LE(p + k * 8), ...code.subarray(p + k * 8 + 4, p + k * 8 + 8)]))
  }
  return lists
}

const GEARS = ['gym_gear01', 'gym_gear01_2', 'gym_gear02', 'gym_gear02_2', 'gym_gear03', 'gym_gear03_2', 'gym_gear04', 'gym_gear04_2']
// un pas du jeu (64 par tour) : autour de l'axe est-ouest (roues dressées) ou de la verticale (roues couchées)
const turns = (spin: typeof spinX): Frame[] => Array.from({ length: 64 }, (_, k) => ({ spin: spin((k * Math.PI) / 32) }))
const TURN = turns(spinX)
const FLAT_TURN = turns(spinY)

/** Images d'une arène : modèles retrouvés par leur nom (ou par la table du jeu) et bruitages. */
function artFor(rom: NdsRom, data: GymMechanism): GymData['art'] {
  const fx = (name: string, frames?: Frame[]): PieceSpec => [EFFECTS, name, frames]
  const prop = (name: string | number, frames?: Frame[]): PieceSpec => [BUILD, name, frames]
  switch (data.kind) {
    case 'eterna': {
      const art = gymArt(rom, { jet: fx('gym04_hunsui') }, ['clock', 'clockEnd'])
      for (const [key, name] of [['hour', 'gym04_hari_s'], ['minute', 'gym04_hari_l']]) {
        const file = modelNamed(rom, BUILD, name)
        const model = file < 0 ? null : gymModel(rom, BUILD, file)
        const piece = model && flatPiece(model)
        if (piece) art.pieces[key] = piece
      }
      return art
    }
    case 'pastoria': return gymArt(rom, { water: prop('r04_w'), ...buttonSpecs(rom) }, ['water'])
    case 'veilstone': return gymArt(rom, { bag: fx('gym07_sandbag'), tire: fx('gym07_woodbox0'), ...swingSpecs(rom) }, ['kick', 'slide', 'hit', 'topple'])
    case 'canalave': {
      const specs: Record<string, PieceSpec> = { floor1: prop('gym02_2f'), floor2: prop('gym02_3f'), floor3: prop('gym02_4f') }
      for (const id of new Set(data.platforms.map((p) => p.model!))) specs[`plate${id}`] = prop(id)
      return gymArt(rom, specs, ['lift', 'liftStop'])
    }
    case 'sunyshore': {
      const specs: Record<string, PieceSpec> = {}
      for (const g of data.gears) specs[g.piece] = prop(Number(g.piece.slice(4).split('v')[0]), g.vertical ? TURN : FLAT_TURN)
      for (const s of data.switches) specs[s.piece] = prop(Number(s.piece.slice(6)))
      return gymArt(rom, specs, ['gear'])
    }
    case 'snowpoint': {
      const file = modelNamed(rom, EFFECTS, 'gym06_o1')
      const frames = textureSteps(rom, file)
      return gymArt(rom, { ball: [EFFECTS, file, frames] }, ['snow'])
    }
    // un symbole par porte : les trois de la première salle, puis les cinq de la seconde
    case 'hearthome': return gymArt(rom, Object.fromEntries(data.doors.map((_, i) => [`clue${i}`, fx(`gym05_hint0${i + (data.doors.length > 3 ? 4 : 1)}`)])), [])
    default: return undefined
  }
}

/** Les images de l'éclatement : le modèle avec chacune de ses textures (elles ne diffèrent que par leur numéro). */
function textureSteps(rom: NdsRom, file: number): Frame[] | undefined {
  const data = rom.narc(EFFECTS)[file]
  const base = gymModel(rom, EFFECTS, file)
  if (!data || !base) return undefined
  const b = unpacked(data)
  const at = g3dBlocks(b).get('TEX0')
  if (at === undefined) return undefined
  const tex = parseTex0(b, at)
  const first = tex.textures[0]?.name
  const pal = tex.palettes[0]?.name
  return tex.textures.map((_, k): Frame => ({
    model: parseBmd(b, { textures: { textures: [{ ...tex.textures[k], name: first }], palettes: [{ ...tex.palettes[k], name: pal }], decode: () => tex.decode(k, k) } }) ?? base
  }))
}

/** Pente de chaque case, dans les quatre sens : hauteur quatre points plus loin, comme le jeu la mesure sur la glace. */
function slopesOf(rom: NdsRom, zone: number): number[] {
  const header = readZoneHeaders(rom)[zone]
  const area = readZone(rom, header)
  const matrix = readMatrix(rom, header.matrix)
  return area.tiles.map((_, i) => {
    const X = area.originX + (i % area.width)
    const Z = area.originZ + Math.floor(i / area.width)
    const plates = readPlates(rom, matrix.lands[(Z >> 5) * matrix.width + (X >> 5)])
    const at = (dx: number, dz: number): number => Math.max(...heightsAt(plates, (X & 31) * 16 - 248 + dx, (Z & 31) * 16 - 248 + dz))
    const here = at(0, 0)
    return [[0, -4], [0, 4], [-4, 0], [4, 0]].reduce((n, [dx, dz], k) => {
      const d = at(dx, dz) - here
      return n + (Number.isFinite(d) && Math.abs(d) > 0.1 ? Math.sign(d) + 1 : 1) * 3 ** k
    }, 0)
  })
}

const SNOWBALL = 118 // apparence des boules de neige dans les évènements

/** Les cases à bouton de la salle, lues dans ses déclencheurs et leurs scripts. */
export function gymPresses(people: { coords: { x: number; y: number; script: number }[]; scriptIr?: { scripts: Record<string, unknown[][]> } | null } | null | undefined): [string, number][] {
  return (people?.coords ?? []).flatMap((c): [string, number][] => {
    const op = people?.scriptIr?.scripts[String(c.script - 0x8000000)]?.find((o) => o[0] === 'dsgym')
    return op ? [[`${c.x},${c.y}`, Number(op[2] ?? 0)]] : []
  })
}

/** Étage d'un personnage de Joliberges : les étages sont espacés de dix cases de haut. */
export const personFloor = (p: Person): number => Math.max(0, Math.min(3, Math.round(p.y / 65536 / 10)))

/** Mécanisme de la zone ; undefined hors des arènes. */
export function gymData(rom: NdsRom, zone: number): GymData | undefined {
  const data = gymMechanism(rom, zone)
  const art = data && artFor(rom, data)
  // étages vus d'en haut : la caméra de la salle donne leur taille
  const cam = data?.kind === 'canalave' ? zoneCamera(rom, readZoneHeaders(rom)[zone]) : undefined
  if (art && cam && !cam.ortho) art.camera = { distance: cam.distance, pitch: cam.pitch }
  return data && { ...data, art }
}

function gymMechanism(rom: NdsRom, zone: number): GymMechanism | undefined {
  const header = readZoneHeaders(rom)[zone]
  const m = /^C0([2456789])GYM010([1-3])$/.exec(header?.name ?? '')
  if (!m) return undefined
  const [, city, room] = m
  const area = readZone(rom, header)
  const events = readEvents(rom, header.events)
  const local = (p: { x: number; z: number }): [number, number] => [p.x - area.originX, p.z - area.originZ]
  if (city === '5') {
    if (room !== '2' && room !== '3') return undefined // salles de dresseurs : la sortie du fond change à chaque visite
    const r = Number(room) - 2
    const floor = (x: number, y: number): boolean => { const t = area.tiles[y * area.width + x]; return !!t && !t.blocked }
    return { kind: 'hearthome', doors: events.doors.map(local).filter(([, y]) => y === 2).sort((a, b) => a[0] - b[0]), clues: clueCells(rom, r, floor), lamp: gymLamp(rom, r) }
  }
  if (city === '9') {
    if (room !== '1') return undefined
    const balls = events.people.filter((p) => p.sprite === SNOWBALL).map((p): [number, number, number] => [p.id, ...local(p)])
    return { kind: 'snowpoint', balls, slopes: slopesOf(rom, zone), width: area.width }
  }
  if (city === '6') {
    // le script du déclencheur dit la couleur : bleu (eau haute), vert (moyenne), jaune (basse)
    const first = Math.min(...events.triggers.map((t) => t.script))
    const matrix = readMatrix(rom, header.matrix)
    const heights = area.tiles.map((_, i) => {
      const X = area.originX + (i % area.width)
      const Z = area.originZ + Math.floor(i / area.width)
      const block = (Z >> 5) * matrix.width + (X >> 5)
      const tile = area.tiles[i]
      if (!tile) return 0
      const h = tileHeights(readPlates(rom, matrix.lands[block]), X & 31, Z & 31).map((v) => Math.round(v + blockAltitude(matrix.altitudes?.[block])))
      // passage à deux étages : celui par où l'on passe
      const gate = GYM_GATES[tile.kind]
      return h.includes(gate) ? gate : Math.min(...h)
    })
    return { kind: 'pastoria', buttons: events.triggers.map((t) => [...local(t), Math.max(0, 2 - (t.script - first))]), heights, kinds: area.tiles.map((c) => c?.kind ?? 0) }
  }
  const t = gymTables(rom)
  if (!t) return undefined
  if (room !== '1' && city !== '8') return undefined
  if (city === '2') return { kind: 'canalave', floors: t.floors, platforms: t.platforms, people: events.people.map((p) => [p.id, personFloor(p)]) }
  if (city === '4') return { kind: 'eterna', clock: t.clock, fountain: t.fountain, jumps: t.jumps, times: t.times }
  if (city === '7') return { kind: 'veilstone', table: t.veil, bags: t.bags, tires: t.tires }
  const r = Number(room) - 1
  const south = Math.max(...events.doors.map((d) => local(d)[1]))
  return { kind: 'sunyshore', room: r, entrance: south, ...t.rooms[r], gears: gearsOf(rom, r), switches: switchesOf(rom, zone) }
}
