// Une zone d'Unys -> carte jouable par la scène 2D (sans les images, dessinées ailleurs). Pendant de nds/gen4/sinnohMap.
import { EMPTY_EVENTS } from '../../../shared/mapEvents'
import type { MapConnection, MapData } from '../../../shared/maps'
import { sinnohMapId } from '../../../shared/sinnoh'
import type { UnysSeason } from '../../../shared/unysSeason'
import type { MapMatrix } from '../gen4/gen4Maps'
import type { Stand } from '../gen4/gen4Render'
import { relief, wallCodes } from '../gen4/sinnohTiles'
import type { NdsRom } from '../ndsRom'
import { readGen5Events } from './gen5Events'
import { gen5HeightAt } from './gen5Heights'
import { readGen5Layers } from './gen5Land'
import { readGen5BlockSizes } from './gen5MapTypes'
import { zoneBlocks, type Gen5Block } from './gen5Matrix'
import { unysRails, type UnysRails } from './gen5RailCells'
import { patchGen5Matrix } from './gen5Replace'
import { whiteZone } from './gen5Version'
import { readGen5Zones, type Gen5Zone } from './gen5Zones'
import { floorStack, unysFloor } from './unysFloors'
import { closeCliffs, COUNTER_CLASS, PC_CLASS, unysStack, type Stack } from './unysTiles'
import { unysWarps } from './unysWarps'

export type UnysMap = Omit<MapData, 'pngBase64' | 'topPngBase64' | 'sprites' | 'scenery'>

const EMPTY = 0xffff
const TILE = 16
const PIECE = 32 // côté d'un morceau d'image, en cases
const DECK = 16 // écart de hauteur entre un pont et ce qui passe dessous
const BIKE = 0x400 // drapeaux de l'en-tête
const FLY = 0x2000

const zones = new WeakMap<NdsRom, Gen5Zone[]>()
export function unysZones(rom: NdsRom): Gen5Zone[] {
  let z = zones.get(rom)
  if (!z) zones.set(rom, (z = readGen5Zones(rom)))
  return z
}

export interface UnysFrame {
  zone: Gen5Zone
  m: MapMatrix
  side: number // cases par côté de bloc
  blocks: Gen5Block[]
  rails: UnysRails | null
  x0: number // en blocs (fraction de bloc pour un lieu sans cases)
  z0: number
  width: number // en cases
  height: number
}

/** Le cadre d'une zone : le plus petit rectangle de blocs qui la contient. */
/** `events` : évènements arrivés dans la partie, qui changent des morceaux de carte (commande 218). */
export function unysFrame(rom: NdsRom, zoneId: number, season: UnysSeason, events: readonly number[] = []): UnysFrame {
  const zone = unysZones(rom)[whiteZone(zoneId)]
  if (!zone) throw new Error(`zone inconnue : ${zoneId}`)
  const m = patchGen5Matrix(rom, zone.matrix, { season, events })
  const blocks = zoneBlocks(m, zone.id)
  if (!blocks.length) throw new Error(`zone sans carte : ${zoneId}`)
  const side = readGen5BlockSizes(rom)[zone.mapType] / TILE
  const rails = unysRails(rom, zone.id)
  // un lieu sans cases : seulement ce que ses rails traversent (ils sortent parfois de ses blocs)
  const bare = rails !== null && blocks.every((b) => !readGen5Layers(rom, b.land).length)
  const xs = bare ? [] : blocks.map((b) => b.bx)
  const zs = bare ? [] : blocks.map((b) => b.bz)
  const unit = bare ? PIECE / side : 1 // le Pont Sagiciel a de très grands blocs, presque vides
  if (rails) {
    const at = (v: number): number => Math.floor(v / (unit * side)) * unit
    xs.push(at(rails.box.x0), at(rails.box.x1))
    zs.push(at(rails.box.z0), at(rails.box.z1))
  }
  const x0 = Math.min(...xs)
  const z0 = Math.min(...zs)
  return { zone, m, side, blocks, rails, x0, z0, width: (Math.max(...xs) + unit - x0) * side, height: (Math.max(...zs) + unit - z0) * side }
}

/** Zones voisines : celles qui ont un bloc collé à l'un des nôtres dans la même matrice. */
function connectionsOf(rom: NdsRom, f: UnysFrame): MapConnection[] {
  const { m, zone } = f
  if (!m.zones) return []
  const found = new Map<number, MapConnection>()
  const sides = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]] as const
  for (const b of f.blocks)
    for (const [dir, dx, dz] of sides) {
      const [x, z] = [b.bx + dx, b.bz + dz]
      if (x < 0 || z < 0 || x >= m.width || z >= m.height) continue
      const other = m.zones[z * m.width + x]
      if (other === EMPTY || other === zone.id || found.has(other) || m.lands[z * m.width + x] === EMPTY || unysZones(rom)[other]?.matrix !== zone.matrix) continue
      const theirs = zoneBlocks(m, other)
      const at = { x: (Math.min(...theirs.map((k) => k.bx)) - f.x0) * f.side, y: (Math.min(...theirs.map((k) => k.bz)) - f.z0) * f.side }
      found.set(other, { dir, at, offset: dir === 'up' || dir === 'down' ? at.x : at.y, ...sinnohMapId(other) })
    }
  return [...found.values()]
}

/** Les couches de chaque case du cadre ; null : case d'une voisine ou du vide. */
function stacksOf(rom: NdsRom, f: UnysFrame): (Stack | null)[] {
  const out: (Stack | null)[] = new Array(f.width * f.height).fill(null)
  for (const b of f.blocks) {
    const layers = readGen5Layers(rom, b.land)
    const n = Math.sqrt(layers[0]?.length ?? 0)
    for (let i = 0; i < n * n; i++) {
      const [tx, tz] = [i % n, Math.floor(i / n)]
      const stack = layers.map((l, k) => ({ tile: l[i], h: gen5HeightAt(rom, b.land, (tx + 0.5) * TILE, (tz + 0.5) * TILE, k) }))
      out[((b.bz - f.z0) * f.side + tz) * f.width + (b.bx - f.x0) * f.side + tx] = stack
    }
  }
  for (const [key, rail] of f.rails?.cells ?? []) {
    const [x, z] = key.split(',').map(Number)
    const i = (z - f.z0 * f.side) * f.width + x - f.x0 * f.side
    const ground = out[i]
    if (!ground || ground.every((l) => l.tile.blocked)) out[i] = rail
    else if (rail.some((l) => !l.tile.blocked)) out[i] = [...ground.filter((g) => rail.every((r) => Math.abs(r.h - g.h) >= DECK)), ...rail] // le rail passe au-dessus
  }
  return out
}

export function unysMap(rom: NdsRom, zoneId: number, season: UnysSeason, events: readonly number[] = []): UnysMap {
  const f = unysFrame(rom, zoneId, season, events)
  const { width, height, zone } = f
  const floor = unysFloor(zoneId)
  const stacks = stacksOf(rom, f).map((s, i) => (s && floor !== null ? floorStack(rom, floor, i % width, Math.floor(i / width), s) : s))
  const cells = stacks.map(unysStack)
  closeCliffs(cells, width)
  const grid = cells.map((c) => c.cell)
  const warps = unysWarps(floor ? { ...readGen5Events(rom, zone), warps: [] } : readGen5Events(rom, zone), { x0: f.x0 * f.side, z0: f.z0 * f.side, width, height, cells: grid, rail: f.rails?.place })
  const collision = grid.map((c) => c.coll)
  const ledges = grid.map((c) => c.ledge)
  const { elevations, lift, liftOver } = relief(cells.map((c) => c.heights), cells.map((c) => c.tile), collision, width)
  const classed = (kind: number): number[] => stacks.flatMap((s, i) => (s?.some((l) => l.tile.kind === kind) ? [i] : []))
  const counters = classed(COUNTER_CLASS)
  return {
    width,
    height,
    collision,
    ledges: ledges.some((l) => l) ? ledges : undefined,
    elevations,
    lift,
    liftOver,
    owned: stacks.some((s) => !s) ? stacks.map((s) => (s ? 1 : 0)) : undefined,
    wildAttr: grid.map((c) => c.attr),
    walls: wallCodes(grid.map((c) => c.closed), width),
    warps,
    connections: connectionsOf(rom, f),
    bikeOk: (zone.flags & BIKE) !== 0,
    flyOk: (zone.flags & FLY) !== 0,
    runOk: true, // en 5e génération, on court aussi dans les maisons
    mapsec: zone.place,
    objects: [],
    scriptIr: null,
    events: EMPTY_EVENTS,
    counters: counters.length ? counters : undefined,
    anim: null,
    pcs: classed(PC_CLASS).map((i) => ({ x: i % width, y: Math.floor(i / width), id: 0 }))
  }
}

/** Cases où l'on se tient, pour l'image d'un lieu dont une seule couche compte (unysFloors). */
export function unysStands(rom: NdsRom, zoneId: number, season: UnysSeason): Stand[] {
  const f = unysFrame(rom, zoneId, season)
  const floor = unysFloor(zoneId) ?? 0
  return stacksOf(rom, f).flatMap((s, i) => {
    const [x, z] = [i % f.width, Math.floor(i / f.width)]
    const top = s && floorStack(rom, floor, x, z, s)[0]
    return top && !top.tile.blocked ? [{ tx: f.x0 * f.side + x, tz: f.z0 * f.side + z, h: top.h, deck: null }] : []
  })
}
