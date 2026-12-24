// Ce que la montre voit du terrain : objets cachés autour du joueur, sa place dans la région, baies et errants.
import type { SaveData, SaveLocation } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { BERRY_STAGE, type SinnohBerrySave } from '@shared/sinnohBerries'
import { SINNOH_HIDDEN } from '@shared/sinnohRun/items'
import { berriesAt } from './sinnohBerryState'
import type { WatchData, WatchPoint } from '@shared/sinnohWatchArt'
import { readEvents } from './nds/gen4/gen4Events'
import { readGen4Items } from './nds/gen4/gen4Items'
import { readMatrix, readZoneHeaders } from './nds/gen4/gen4Maps'
import { readZone } from './nds/gen4/gen4Zone'
import type { NdsRom } from './nds/ndsRom'
import { roamTables } from './sinnohRoam'

const OVERWORLD = 0 // matrice de la région entière
const BLOCK = 32
const HIDDEN_SCRIPTS = 8000
const BERRY_SCRIPTS = [2800, 3000]
const cellOf = (x: number, z: number): WatchPoint => ({ x: Math.floor(x / BLOCK), y: Math.floor(z / BLOCK) })

/** Objets cachés pas encore ramassés, dans la fenêtre de recherche (15 x 14 cases autour du joueur). */
export function hiddenAround(rom: NdsRom, zone: number, at: { x: number; z: number }, flags: ReadonlySet<number>): WatchData['hidden'] {
  const header = readZoneHeaders(rom)[zone]
  const items = readGen4Items(rom)
  return readEvents(rom, header.events).signs.flatMap((s) => {
    const id = s.script - HIDDEN_SCRIPTS
    const dx = s.x - at.x
    const dz = s.z - at.z
    if (!items.hidden.has(id) || flags.has(SINNOH_HIDDEN + id) || Math.abs(dx) > 7 || dz < -7 || dz > 6) return []
    return [{ dx, dz, range: items.hiddenRange.get(id) ?? 0 }]
  })
}

/** Bloc de la région où se trouve le joueur ; à l'intérieur, celui de la sortie la plus proche. */
export function regionCell(rom: NdsRom, zone: number, at: { x: number; z: number }): WatchPoint | null {
  const zones = readZoneHeaders(rom)
  if (zones[zone].matrix === OVERWORLD) return cellOf(at.x, at.z)
  const seen = new Set([zone])
  for (const queue = [zone]; queue.length; ) {
    for (const d of readEvents(rom, zones[queue.shift()!].events).doors) {
      if (d.zone >= zones.length || seen.has(d.zone)) continue
      if (zones[d.zone].matrix === OVERWORLD) {
        const out = readEvents(rom, zones[d.zone].events).doors[d.door]
        if (out) return cellOf(out.x, out.z)
      }
      seen.add(d.zone)
      queue.push(d.zone)
    }
  }
  return null
}

interface Patch extends WatchPoint { patch: number }
const patches = new WeakMap<NdsRom, Patch[]>()
/** Plants de baies de la région, avec leur numéro. */
export function berryPatches(rom: NdsRom): Patch[] {
  let out = patches.get(rom)
  if (out) return out
  out = readZoneHeaders(rom).flatMap((z) =>
    z.matrix !== OVERWORLD ? [] : readEvents(rom, z.events).people.filter((p) => p.script >= BERRY_SCRIPTS[0] && p.script < BERRY_SCRIPTS[1]).map((p) => ({ ...cellOf(p.x, p.z), patch: p.data[0] }))
  )
  patches.set(rom, out)
  return out
}

/** Blocs où des baies attendent d'être cueillies. */
export function ripeCells(rom: NdsRom, plants: SinnohBerrySave['patches']): WatchPoint[] {
  const cells = new Map(berryPatches(rom).filter((p) => plants[p.patch]?.stage === BERRY_STAGE.fruit).map((p) => [`${p.x},${p.y}`, { x: p.x, y: p.y }]))
  return [...cells.values()]
}

/** Créatures errantes : au milieu de la route où la partie les place. */
function roamerCells(rom: NdsRom, save: SaveData): WatchPoint[] {
  const tables = roamTables(rom)
  const mons = Object.values(save.sinnohRoam?.mons ?? {})
  if (!tables || !mons.length) return []
  const grid = readMatrix(rom, OVERWORLD)
  return mons.flatMap((m) => {
    const cells = (grid.zones ?? []).flatMap((z, i) => (z === tables.zones[m.at] ? [{ x: i % grid.width, y: Math.floor(i / grid.width) }] : []))
    if (!cells.length) return []
    const mid = cells[cells.length >> 1]
    return [{ x: mid.x, y: mid.y }]
  })
}

export function watchFieldOf(rom: NdsRom, save: SaveData, here: SaveLocation | null): Pick<WatchData, 'hidden' | 'player' | 'berries' | 'roamers' | 'marks'> {
  const flags = new Set(save.story?.flags ?? [])
  const out = { hidden: [] as WatchData['hidden'], player: null as WatchPoint | null, berries: ripeCells(rom, berriesAt(rom, save, Date.now()).state.patches), roamers: roamerCells(rom, save), marks: save.watchMarks ?? [] }
  const zone = here ? sinnohZone(here.group, here.index) : -1
  const header = readZoneHeaders(rom)[zone]
  if (!here || !header) return out
  const origin = readZone(rom, header)
  const at = { x: origin.originX + here.x, z: origin.originZ + here.y }
  return { ...out, player: regionCell(rom, zone, at), hidden: hiddenAround(rom, zone, at, flags) }
}
