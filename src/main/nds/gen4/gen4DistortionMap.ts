// Le Monde Distorsion à plat : le sol de l'étage garde ses cases, chaque mur, plafond ou étage haut est « déplié » à
// droite, dans le sens des flèches de la console. On passe de l'un à l'autre aux points de saut de la ROM.
import {
  CEILING, DW_DIRS, FLOOR, panelAttr, panelCell, panelSize, panelSpot, type DwData, type DwDir, type DwJump, type Spot
} from '../../../shared/distortion'
import type { NdsRom } from '../ndsRom'
import { readDistortion, type DwMap, type Platform } from './gen4DistortionData'
import { passengers } from './gen4DistortionScenes'
import { LIFT, blockAltitude, readPlates, tileHeights } from './gen4Heights'
import { readMatrix, readTiles, readZoneHeaders, type ZoneHeader } from './gen4Maps'
import type { Tile } from './gen4Tiles'
import { assembleZone, zoneBlocks, type ZoneMap } from './gen4Zone'

const GAP = 20 // colonnes de vide entre le sol et les panneaux : ils ne se voient pas ensemble
const WATERFALL = 21
const VOID_WATER = 0x15
export const INVISIBLE = 0x2000 // apparence « aucune » : une case à examiner
const JUMP_TWICE: Record<number, DwDir> = { 0x5a: 'up', 0x5b: 'down', 0x5c: 'left', 0x5d: 'right' }
const STEP: Record<DwDir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const inside = (p: Platform, s: Spot): boolean =>
  s.x >= p.bounds.x && s.x <= p.bounds.x + p.bounds.sx && s.y >= p.bounds.y && s.y <= p.bounds.y + p.bounds.sy && s.z >= p.bounds.z && s.z <= p.bounds.z + p.bounds.sz

/** Une surface dépliée : sa boîte dans le monde et son rectangle dans la carte à plat. */
export interface Face { kind: number; bounds: Platform['bounds']; x: number; y: number; w: number; h: number }

export interface Layout {
  faces: Face[]
  zone: ZoneMap
  data: DwMap
  floorY: number
  lift: number[] // par case : hauteur du sol sous elle (pixels à l'écran), 0 sur les panneaux
  dw: DwData
  /** Case (dans la carte à plat) d'un point du monde ; `panel` : sur cette surface-là (-1 = le sol). */
  cell(s: Spot, panel?: number): { x: number; y: number }
}

/** Surfaces qui contiennent un point : -1 (le sol), ou le numéro d'une plateforme ; les murs d'abord. */
function surfaces(map: DwMap, floorY: number, s: Spot): number[] {
  const out = map.platforms.flatMap((p, i) => (inside(p, s) ? [i] : [])).sort((a, b) => map.platforms[b].kind - map.platforms[a].kind)
  return s.y === floorY ? [...out, -1] : out
}

const cache = new WeakMap<NdsRom, Map<number, Layout | null>>()

function floorOf(rom: NdsRom, header: ZoneHeader): ZoneMap {
  return assembleZone(zoneBlocks(readMatrix(rom, header.matrix), header.id), (land) => readTiles(rom, land))
}

export function distortionLayout(rom: NdsRom, header: ZoneHeader): Layout | null {
  let zones = cache.get(rom)
  if (!zones) cache.set(rom, (zones = new Map()))
  let found = zones.get(header.id)
  if (found === undefined) {
    zones.set(header.id, (found = build(rom, header)))
    // Cynthia descend avec le joueur sur la dalle : elle n'est pas dans la table de l'étage d'arrivée. Une fois
    // l'étage rangé : le trajet de la dalle le redemande.
    if (found) for (const p of passengers(rom, header)) found.dw.objects.push({ localId: p.localId, cond: 3, value: p.value, dir: 'down', x: p.x, y: p.y })
  }
  return found
}

function build(rom: NdsRom, header: ZoneHeader): Layout | null {
  const data = readDistortion(rom).maps.get(header.id)
  if (!data) return null
  const floor = floorOf(rom, header)
  const floorY = data.offset.y + 1
  // rangement des panneaux : en colonne à droite du sol, une nouvelle colonne quand ça dépasse
  let [px, py, wide] = [floor.width + GAP, 0, 0]
  // les sols d'une même hauteur se touchent : un seul panneau
  const faces: { kind: number; bounds: Platform['bounds']; parts: Platform[] }[] = []
  const faceOf = data.platforms.map((p) => {
    let n = p.kind === FLOOR ? faces.findIndex((f) => f.kind === FLOOR && f.bounds.y === p.bounds.y) : -1
    if (n < 0) return faces.push({ kind: p.kind, bounds: { ...p.bounds }, parts: [p] }) - 1
    const [a, b] = [faces[n].bounds, p.bounds]
    const x = Math.min(a.x, b.x)
    const z = Math.min(a.z, b.z)
    faces[n].bounds = { x, y: a.y, z, sx: Math.max(a.x + a.sx, b.x + b.sx) - x, sy: 0, sz: Math.max(a.z + a.sz, b.z + b.sz) - z }
    faces[n].parts.push(p)
    return n
  })
  const at = faces.map((p) => {
    const size = panelSize(p.kind, p.bounds)
    if (py && py + size.h > floor.height + 32) [px, py, wide] = [px + wide + GAP, 0, 0]
    const rect = { x: px, y: py, ...size }
    py += size.h + GAP
    wide = Math.max(wide, size.w)
    return rect
  })
  const width = Math.max(floor.width, ...at.map((r) => r.x + r.w + 2))
  const height = Math.max(floor.height, ...at.map((r) => r.y + r.h + 2))
  const tiles = new Array<Tile | null>(width * height).fill(null)
  // au 3e sous-sol le vide est noté « eau » : la console n'y laisse pas surfer
  const sea = floor.tiles[0]?.kind === VOID_WATER
  floor.tiles.forEach((t, i) => (tiles[Math.floor(i / floor.width) * width + (i % floor.width)] = sea && t?.kind === VOID_WATER ? { kind: 0, blocked: true } : t))
  const panels: DwData['panels'] = faces.map((p, n) => {
    const r = at[n]
    const walk: number[] = []
    const water: number[] = []
    for (let row = 0; row < r.h; row++)
      for (let col = 0; col < r.w; col++) {
        const spot = panelSpot(p.kind, p.bounds, col, row)
        const part = p.parts.length === 1 ? p.parts[0] : p.parts.find((q) => inside(q, spot))
        const i = part ? panelAttr(part.kind, part.bounds, spot) : -1
        const v = part && i >= 0 && i * 2 + 2 <= part.attr.length ? part.attr.readUInt16LE(i * 2) : 0xffff
        const t = { blocked: v === 0xffff || (v & 0x8000) !== 0, kind: v === 0xffff ? 0 : v & 0xff }
        const c = (r.y + row) * width + r.x + col
        tiles[c] = t
        if (!t.blocked && !JUMP_TWICE[t.kind]) walk.push(c)
        if (!t.blocked && (t.kind === 0x10 || t.kind === 0x15)) water.push(c)
      }
    return { ...r, kind: p.kind, walk, water }
  })
  const solid = (i: number, s: Spot): boolean => {
    if (i < 0) {
      const t = floor.tiles[(s.z - data.offset.z) * floor.width + s.x - data.offset.x]
      return !!t && !t.blocked
    }
    const p = data.platforms[i]
    const k = panelAttr(p.kind, p.bounds, s)
    return k >= 0 && k * 2 + 2 <= p.attr.length && (p.attr.readUInt16LE(k * 2) & 0x8000) === 0
  }
  const cell = (s: Spot, panel?: number): { x: number; y: number } => {
    // debout : un sol d'abord (le haut d'un mur touche le sol d'au-dessus), puis le sol de base, puis un mur ;
    // on prend la première de ces surfaces qui porte vraiment une case à cet endroit
    const all = surfaces(data, floorY, s)
    const rank = (i: number): number => (i < 0 ? 1 : data.platforms[i].kind === FLOOR ? 0 : 2)
    const sorted = [...all].sort((a, b) => rank(a) - rank(b))
    const n = panel ?? sorted.find((i) => solid(i, s)) ?? sorted[0] ?? -1
    if (n < 0) return { x: s.x - data.offset.x, y: s.z - data.offset.z }
    const p = faces[faceOf[n]]
    const c = panelCell(p.kind, p.bounds, s)
    return { x: at[faceOf[n]].x + c.col, y: at[faceOf[n]].y + c.row }
  }

  const jumps: DwJump[] = []
  const open = (x: number, y: number): boolean => {
    const t = x >= 0 && y >= 0 && x < width && y < height ? tiles[y * width + x] : null
    return !!t && !t.blocked && !JUMP_TWICE[t.kind]
  }
  // points de saut de la ROM : on part d'une surface, on arrive sur une autre
  for (const j of data.jumps) {
    const to = j.kind < 4 && j.index >= 0 ? j.index : -1
    const from = surfaces(data, floorY, j.at).filter((n) => n !== to)[0]
    if (from === undefined) continue
    const a = cell(j.at, from)
    const b = cell({ x: j.at.x + j.move.x, y: j.at.y + j.move.y, z: j.at.z + j.move.z }, to)
    jumps.push({ x: a.x, y: a.y, dir: DW_DIRS[j.dir], tx: b.x, ty: b.y })
  }
  // cases « saut de deux » : on passe par-dessus les deux cases du trou
  tiles.forEach((t, i) => {
    const dir = t && JUMP_TWICE[t.kind]
    if (!dir) return // la ROM les marque bloquées : on les enjambe
    const [dx, dy] = STEP[dir]
    const x = (i % width) - dx
    const y = Math.floor(i / width) - dy
    if (open(x, y) && open(x + 3 * dx, y + 3 * dy)) jumps.push({ x, y, dir, tx: x + 3 * dx, ty: y + 3 * dy })
  })
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]
    if (t && JUMP_TWICE[t.kind]) tiles[i] = { ...t, blocked: true }
  }
  waterfall(rom, header.id, data, floorY, cell, jumps)
  const lift = data.lifts.find((f) => f.dir < 2)
  const free = tiles.findIndex((t) => t && !t.blocked)
  const entry = lift ? cell(lift.at) : { x: free % width, y: Math.floor(free / width) }
  // un objet au sol (drapeau « déjà pris ») suit la règle ordinaire des cartes, pas l’avancée de la scène
  const staged = data.objects.filter((o) => o.gfx !== INVISIBLE && !o.flag)
  const objects: DwData['objects'] = staged.map((o) => ({ localId: o.localId, cond: o.cond, value: o.value, dir: DW_DIRS[o.dir], ...cell({ ...o.at, y: floorY }, -1) }))
  // objets à l’étage haut : sur son panneau
  staged.forEach((o, i) => o.at.y > floorY + 1 && data.platforms.length && Object.assign(objects[i], cell(o.at)))
  const falls = readDistortion(rom).falls.filter((f) => f.zone === header.id).map((f) => ({ ...cell({ x: f.x, y: floorY, z: f.z }, -1), pit: f.flag }))
  const zone: ZoneMap = { originX: data.offset.x, originZ: data.offset.z, width, height, tiles }
  const ground = floorLift(rom, header, floor, width, height)
  return { zone, data, floorY, lift: ground.lift, cell, faces: faces.map((f, n) => ({ kind: f.kind, bounds: f.bounds, ...at[n] })), dw: { floor: { w: floor.width, h: floor.height }, lift: ground.base, panels, jumps, objects, falls, entry } }
}

// Le décor du sol est dessiné à sa vraie hauteur, donc plus haut que ses cases : on la relit dans les plaques de
// hauteur de chaque terrain. Une case sans plaque (dalle posée au-dessus du vide) prend la hauteur la plus courante.
function floorLift(rom: NdsRom, header: ZoneHeader, floor: ZoneMap, width: number, height: number): { lift: number[]; base: number } {
  const m = readMatrix(rom, header.matrix)
  const heights = floor.tiles.map((t, i) => {
    if (!t) return undefined
    const x = floor.originX + (i % floor.width)
    const z = floor.originZ + Math.floor(i / floor.width)
    const block = (z >> 5) * m.width + (x >> 5)
    const h = tileHeights(readPlates(rom, m.lands[block]), x & 31, z & 31)[0]
    return h === undefined ? undefined : h + blockAltitude(m.altitudes?.[block])
  })
  const count = new Map<number, number>()
  heights.forEach((h, i) => h !== undefined && !floor.tiles[i]!.blocked && count.set(h, (count.get(h) ?? 0) + 1))
  const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const px = (h: number): number => Math.round(LIFT * h)
  const lift = new Array<number>(width * height).fill(0)
  heights.forEach((h, i) => (lift[Math.floor(i / floor.width) * width + (i % floor.width)] = px(h ?? usual)))
  return { lift, base: px(usual) }
}

// La cascade relie le plafond d'eau de l'étage du dessus au bassin de celui qui porte son dessin ; en surfant vers l'est.
function waterfall(rom: NdsRom, zone: number, data: DwMap, floorY: number, cell: Layout['cell'], jumps: DwJump[]): void {
  const maps = [...readDistortion(rom).maps.values()]
  const low = maps.find((m) => m.props.some((p) => p.kind === WATERFALL))
  const prop = low?.props.find((p) => p.kind === WATERFALL)
  if (!low || !prop) return
  const high = maps.find((m) => m.platforms.some((p) => p.kind === CEILING))
  const ceiling = high?.platforms.findIndex((p) => p.kind === CEILING)
  if (!high || ceiling === undefined || (zone !== low.zone && zone !== high.zone)) return
  const x = prop.at.x - 2
  for (let z = prop.at.z - 2; z <= prop.at.z + 1; z++) {
    const here = { x, y: zone === low.zone ? floorY : high.platforms[ceiling].bounds.y, z }
    const a = cell(here, zone === low.zone ? -1 : ceiling)
    // case d'arrivée, calculée dans la carte de l'autre étage
    let b: { x: number; y: number }
    if (zone === low.zone) {
      const p = high.platforms[ceiling]
      const c = panelCell(p.kind, p.bounds, { x, y: p.bounds.y, z })
      const at = distortionLayout(rom, readZoneHeaders(rom)[high.zone])!.dw.panels.find((q) => q.kind === CEILING)!
      b = { x: at.x + c.col, y: at.y + c.row }
    } else b = { x: x - low.offset.x, y: z - low.offset.z }
    jumps.push({ x: a.x, y: a.y, dir: 'right', tx: b.x, ty: b.y, zone: zone === low.zone ? high.zone : low.zone, script: true })
  }
}

