// Pyramide de Combat : carte de l'étage en cours (image, collisions, arrivée, dresseurs, objets au sol, case de sortie) construite depuis
// les graines de la sauvegarde, et scripts de la ROM (dresseur, objet, étage suivant) joints à la carte. Appelé par mapData.getMapData.
import { readFile } from 'fs/promises'
import type { ObjectEvent } from '@shared/maps'
import type { MapEvents, CoordEvent } from '@shared/mapEvents'
import { ITEM_BALL_GFX, PYRAMID_MAPS } from '@shared/frontierPyramid'
import { ROM_BASE, type ScriptIR } from '@shared/scriptIr'
import { createReader, findMapTable, type MapTable, type Reader } from './gbaMaps'
import { buildTable, findStdTable } from './gbaScripts'
import { buildScriptIr } from './scriptIr'
import { encodePng } from './png'
import { encodePngRgba } from './pngRgba'
import { loadTentData } from './battleTent'
import { renderPyramidFloor } from './pyramidMap'
import { ensureTrainers, pyramidLive } from './pyramidLive'
import { writeSave } from './saveStore'
import { activeRom, activeRomPath } from './romStore'

const BOY_1 = 7 // image de repli d'un dresseur dont la classe n'est pas connue

export interface FloorOverride {
  width: number
  height: number
  collision: number[]
  ledges?: number[]
  elevations?: number[]
  walls?: number[]
  wildAttr: number[]
  counters?: number[]
  png: Buffer
  top: Buffer | null
  border: Buffer | null
  spawn: { x: number; y: number }
  objects: ObjectEvent[]
  coords: CoordEvent[]
  code: ScriptIR
  wildRate: number
}

let rom: { sha1: string; buf: Buffer; table: MapTable; reader: Reader } | null = null
const codeMemo = new Map<string, ScriptIR>()
let last: { key: string; out: FloorOverride } | null = null

async function romOf(): Promise<NonNullable<typeof rom> | null> {
  const info = await activeRom()
  const path = await activeRomPath()
  if (!info || !path) return null
  if (rom?.sha1 === info.sha1) return rom
  const buf = await readFile(path)
  const reader = createReader(buf)
  const table = findMapTable(reader)
  if (!table) return null
  rom = { sha1: info.sha1, buf, table, reader }
  return rom
}

// Scripts de la ROM de l'étage (dresseur, objet, étage suivant) : lus une fois
function scriptsOf(r: NonNullable<typeof rom>, offs: number[]): ScriptIR {
  const hit = codeMemo.get(r.sha1)
  if (hit) return hit
  const ir = buildScriptIr(r.reader, buildTable('emerald'), findStdTable(r.reader, buildTable('emerald')) ?? [], offs.map((o) => ROM_BASE + o))
  codeMemo.set(r.sha1, ir)
  return ir
}

export async function pyramidFloorOverride(group: number, index: number): Promise<FloorOverride | null> {
  if (group !== 26 || index !== PYRAMID_MAPS.floor) return null
  const live = await pyramidLive()
  if (!live || !live.s.run) return null

  const { pyr, floor, t, f } = live
  if (pyr.trainerIds.length < floor.trainers) {
    ensureTrainers(f, pyr, floor, live.streak, live.n)
    await writeSave(live.save)
  }
  const key = `${pyr.randoms.join(',')}|${live.n}|${pyr.flags}|${pyr.taken.join(',')}|${pyr.trainerIds.join(',')}`
  if (last?.key === key) return last.out
  const r = await romOf()
  if (!r) return null
  const drawn = renderPyramidFloor(r.buf, r.table, floor)
  if (!drawn) return null
  const m = drawn.map
  const tent = await loadTentData()
  const objects: ObjectEvent[] = []
  for (const o of floor.objects) {
    if (!o.trainer && pyr.taken.includes(o.localId)) continue
    const beaten = o.trainer && (pyr.flags & (1 << (o.localId - 1))) !== 0
    const cls = f.trainers[pyr.trainerIds[o.localId - 1]]?.cls
    objects.push({
      localId: o.localId,
      graphicsId: o.trainer ? (tent?.objGfx[cls ?? -1] ?? BOY_1) : ITEM_BALL_GFX,
      x: o.x,
      y: o.y,
      trainer: o.trainer && !beaten,
      sight: beaten ? 0 : o.src.sight,
      script: ROM_BASE + (o.trainer ? t.scripts.trainer : t.scripts.item),
      movement: o.src.movement,
      range: o.src.range,
      flag: 0
    })
  }
  const exit = floor.exit
  const out: FloorOverride = {
    width: m.width,
    height: m.height,
    collision: m.collision,
    ledges: m.ledges.some((v) => v > 0) ? m.ledges : undefined,
    elevations: new Set(m.elevations).size > 1 ? m.elevations : undefined,
    walls: m.walls.some((v) => v > 0) ? m.walls : undefined,
    wildAttr: m.wildAttr.map((a) => (a & ~(7 << 9)) | (1 << 9)), // comme le jeu : tout l'étage donne des rencontres, quel que soit le bloc
    counters: m.counters.length > 0 ? m.counters : undefined,
    png: encodePng(m.width * 16, m.height * 16, m.pixels),
    top: m.top ? encodePngRgba(m.width * 16, m.height * 16, m.top) : null,
    border: m.border ? encodePngRgba(m.border.width, m.border.height, m.border.pixels) : null,
    spawn: floor.entrance,
    objects,
    coords: exit ? [{ x: exit.x, y: exit.y, trigger: 0, value: 0, script: ROM_BASE + t.scripts.next }] : [], // la case de sortie lance le script « étage suivant » de la ROM
    code: scriptsOf(r, [t.scripts.next, t.scripts.trainer, t.scripts.item, t.scripts.retire]),
    wildRate: t.wildRates[live.n] ?? 0
  }
  last = { key, out }
  return out
}

// Ce que la Pyramide change à la carte lue du cache (appelé par mapData.getMapData avant le chargement des images des personnages).
interface CacheMeta {
  width: number; height: number; collision: number[]; ledges?: number[]; elevations?: number[]; walls?: number[]; wildAttr?: number[]; counters?: number[]
  anim?: unknown; doors?: unknown; blocks?: number[]; events?: MapEvents; script?: ScriptIR | null
}
export interface PyramidExtra {
  info: { retire: number; rest: string; quit: string } // « se reposer » / « abandonner » : script et textes de la ROM
  floor: { png: string; top: string | null; border: string | null; entrance: { x: number; y: number }; wildRate: number } | null
}
export async function pyramidMapInject(group: number, index: number, meta: CacheMeta, objects: ObjectEvent[]): Promise<PyramidExtra | null> {
  if (group !== 26 || (index !== PYRAMID_MAPS.floor && index !== PYRAMID_MAPS.top)) return null
  const live = await pyramidLive()
  const r = live?.s.run ? await romOf() : null
  if (!live || !r) return null
  const over = index === PYRAMID_MAPS.floor ? await pyramidFloorOverride(group, index) : null
  const code = over?.code ?? scriptsOf(r, [live.t.scripts.next, live.t.scripts.trainer, live.t.scripts.item, live.t.scripts.retire])
  const script = meta.script
  meta.script = script
    ? { ...script, scripts: { ...script.scripts, ...code.scripts }, texts: { ...script.texts, ...code.texts }, std: script.std.length ? script.std : code.std }
    : code
  const info = { retire: ROM_BASE + live.t.scripts.retire, rest: live.t.texts.rest, quit: live.t.texts.retire }
  if (!over) return { info, floor: null }
  Object.assign(meta, {
    width: over.width, height: over.height, collision: over.collision, ledges: over.ledges, elevations: over.elevations, walls: over.walls,
    wildAttr: over.wildAttr, counters: over.counters, anim: undefined, doors: undefined, blocks: undefined
  })
  if (meta.events) meta.events = { ...meta.events, coords: over.coords }
  objects.splice(0, objects.length, ...over.objects)
  return {
    info,
    floor: { png: over.png.toString('base64'), top: over.top?.toString('base64') ?? null, border: over.border?.toString('base64') ?? null, entrance: over.spawn, wildRate: over.wildRate }
  }
}
