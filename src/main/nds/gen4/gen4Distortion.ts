// Monde Distorsion : ses personnages, ses ascenseurs, ses dalles mobiles et l'énigme des rochers, mis au format des
// scripts de la carte (déclencheurs sur une case, instructions du moteur). Tout vient des tables de la ROM.
import type { ObjectEvent, SpriteSheet } from '../../../shared/maps'
import {
  DW_NEED_CLEAR, DW_NO_PLATFORM, DW_PLATFORM, DW_PLATFORM_START, DW_PROGRESS_VAR, DW_PUZZLE, DW_ROCK_DONE, DW_SHADOW, DW_SOLVED, type DwRide
} from '../../../shared/distortion'
import type { CoordEvent } from '../../../shared/mapEvents'
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import { isGen4Distortion } from '../../../shared/gen4Songs'
import { sinnohMapId } from '../../../shared/sinnoh'
import { SINNOH_LOOK } from '../../../shared/sinnohLooks'
import { sinnohFlag } from '../../../shared/sinnohFlags'
import type { NdsRom } from '../ndsRom'
import { readDistortion, type DwEvent } from './gen4DistortionData'
import { distortionRides, eventMove, type LiftRide } from './gen4DistortionRides'
import { distortionLayout, INVISIBLE, type Layout } from './gen4DistortionMap'
import { distortionScenes, passengers } from './gen4DistortionScenes'
import { readZoneHeaders } from './gen4Maps'
import { scriptPtr } from './gen4ScriptCompile'

/** Numéros d'emprunt : le script `id` de la zone, compilé pour être appelé (il rend la main). */
export const DW_CALL = 9900

const FILE = 2001 // fichier virtuel des scripts fabriqués ici
const BOULDER = 84
const LEGEND = 230 // la créature de la salle : son script de combat (5) puis celui de la carte (2)
const LEGEND_SCRIPTS = [5, 2]
const isItem = (script: number): boolean => script >= 7000 && script < 8000 // objet au sol : pris une seule fois
const RESULT = 0x800d
const EQ = 1
const NE = 5
const PIT_SCRIPT: Record<number, number> = { 6: 5, 7: 7, 8: 6 } // puits -> scène du gardien

function layoutOf(rom: NdsRom, zone: number): Layout | null {
  return isGen4Distortion(zone) ? distortionLayout(rom, readZoneHeaders(rom)[zone]) : null
}

/** Scripts de la zone dont les personnages et les déclencheurs ont besoin. */
export function distortionIds(rom: NdsRom, zone: number): number[] {
  const l = layoutOf(rom, zone)
  if (!l) return []
  const d = readDistortion(rom)
  const calls = l.data.events.flatMap((e) => e.cmds.filter((c) => c.kind === 5).map((c) => c.args.readUInt16LE(0)))
  if (d.falls.some((f) => f.zone === zone && PIT_SCRIPT[f.flag])) calls.push(...Object.values(PIT_SCRIPT))
  if (l.data.objects.some((o) => o.gfx === LEGEND)) calls.push(...LEGEND_SCRIPTS)
  return [...l.data.objects.map((o) => o.script).filter((s) => s > 0), ...[...calls, ...exits(rom, zone).map(([, id]) => id)].map((s) => DW_CALL + s)]
}

// Les deux passages « à pied » entre le dernier étage et la salle du légendaire : [l'autre zone, le script de départ].
function exits(rom: NdsRom, zone: number): [number, number][] {
  const names = readZoneHeaders(rom)
  const find = (name: string): number => names.findIndex((h) => h.name === name)
  const room = find('D34R0110')
  const last = find('D34R0109')
  return zone === room ? [[last, 4]] : zone === last ? [[room, 2]] : []
}

class Scripts {
  private n = 0
  constructor(private ir: ScriptIR) {}
  reserve(): number {
    return scriptPtr(FILE, this.n++)
  }
  put(at: number, code: IrInstr[]): number {
    this.ir.scripts[String(at - ROM_BASE)] = code
    return at
  }
  add(code: IrInstr[]): number {
    return this.put(this.reserve(), code)
  }
}

const has = (flag: number, set: boolean, to: number): IrInstr[] => [['checkflag', flag], ['goto_if', set ? 1 : 0, to]]
const platform = (n: number, there: boolean): IrInstr => [DW_PLATFORM_START.includes(n) !== there ? 'setflag' : 'clearflag', DW_PLATFORM + n]

export function distortionPeople(
  rom: NdsRom,
  zone: number,
  ir: ScriptIR,
  entry: (id: number) => number,
  sheet: (gfx: number) => SpriteSheet | null,
  landing: (from: number, script: number) => { x: number; y: number } | null // case où le script d'une autre zone dépose
): { objects: ObjectEvent[]; coords: CoordEvent[]; signs: { x: number; y: number; script: number }[]; sprites: Record<number, SpriteSheet> ; rides: DwRide[] } | null {
  const l = layoutOf(rom, zone)
  if (!l) return null
  const dw = readDistortion(rom)
  const scripts = new Scripts(ir)
  const done = scripts.add([['end']])
  const rides: DwRide[] = []
  const call = (id: number): IrInstr[] => (entry(DW_CALL + id) ? [['call', entry(DW_CALL + id)]] : [])
  // La console recharge la carte au retour du combat, avec un drapeau que le script de combat baisse ensuite : on le
  // relève le temps d'appeler le script de la carte.
  const legend = (): IrInstr[] => {
    const [fight, onLoad] = LEGEND_SCRIPTS.map(call)
    const first = ir.scripts[String(entry(DW_CALL + LEGEND_SCRIPTS[1]) - ROM_BASE)]?.[0]
    if (first?.[0] !== 'checkflag') return [...fight, ...onLoad]
    return [...fight, ['setflag', first[1]], ...onLoad, ['clearflag', first[1]]] as IrInstr[]
  }
  const coords: CoordEvent[] = []
  const trigger = (cell: { x: number; y: number }, script: number, value = 0): void =>
    void coords.push({ x: cell.x, y: cell.y, trigger: value, value: 0, script })

  // ---- personnages : une fiche de scène par numéro ; les autres places sont données à la scène ----
  const sprites: Record<number, SpriteSheet> = {}
  const objects: ObjectEvent[] = []
  const signs: { x: number; y: number; script: number }[] = []
  for (const o of l.data.objects) {
    const cell = l.cell(o.at.y > l.floorY + 1 ? o.at : { ...o.at, y: l.floorY })
    let script = o.script ? entry(o.script) : 0
    // le combat, puis la mise à jour que la console fait en revenant sur la carte (avancée 14, départ de la créature)
    if (o.gfx === LEGEND && script) script = scripts.add([...legend(), ['end']])
    if (o.gfx === INVISIBLE) {
      if (script) signs.push({ ...cell, script })
      continue
    }
    if (objects.some((p) => p.localId === o.localId)) continue
    const s = sheet(o.gfx)
    if (!s) continue
    sprites[SINNOH_LOOK + o.gfx] = s
    objects.push({
      localId: o.localId, graphicsId: SINNOH_LOOK + o.gfx, ...cell, trainer: false, sight: 0, script,
      movement: 7 + Math.min(3, Math.max(0, o.dir)), range: 0x11, flag: o.flag && isItem(o.script) ? sinnohFlag(o.flag) : 0, ...(o.gfx === BOULDER ? { pushable: true } : {})
    })
  }

  for (const p of passengers(rom, readZoneHeaders(rom)[zone])) {
    const s = sheet(p.gfx)
    if (!s || objects.some((o) => o.localId === p.localId)) continue
    sprites[SINNOH_LOOK + p.gfx] = s
    objects.push({ localId: p.localId, graphicsId: SINNOH_LOOK + p.gfx, x: p.x, y: p.y, trainer: false, sight: 0, script: 0, movement: 8, range: 0x11, flag: 0 })
  }
  const scenes = distortionScenes(rom, l, ir, scripts)

  // ---- évènements de case (dalles mobiles, scènes, gardiens) : une chaîne par case ----
  const cells = new Map<string, DwEvent[]>()
  for (const e of l.data.events) {
    const c = l.cell({ x: e.at.x, y: e.at.y, z: e.at.z })
    const key = `${c.x},${c.y}`
    cells.set(key, [...(cells.get(key) ?? []), e])
  }
  for (const [key, list] of cells) {
    const [x, y] = key.split(',').map(Number)
    let next = done
    for (const e of [...list].reverse()) {
      const code: IrInstr[] = []
      if (e.cond >= 3 && e.cond <= 5) code.push(['compare_var_to_value', DW_PROGRESS_VAR, e.value], ['goto_if', e.cond === 3 ? NE : e.cond === 4 ? 2 : 0, next])
      else if (e.cond === 1 || e.cond === 2) code.push(...has(DW_PUZZLE + e.value, e.cond === 1, next))
      else if (e.cond === 7) code.push(...has(DW_SHADOW + e.value, true, next)) // ombre pas encore passée
      for (const c of e.cmds) {
        const u = (i: number): number => (c.args.length >= i * 2 + 2 ? c.args.readUInt16LE(i * 2) : 0)
        if ((c.kind === 2 || c.kind === 3) && u(0) === zone) code.push([c.kind === 2 ? 'addobject' : 'removeobject', u(1)], ['dsdwhold', u(1)])
        else if (c.kind === 7) code.push(...scenes.shadow(c.args))
        else if (c.kind === 8) code.push(['setflag', DW_SHADOW + u(0)])
        else if (c.kind === 11) code.push(...scenes.arrival())
        else if (c.kind === 5) code.push(...call(u(0)))
        else if (c.kind === 6) code.push(['setvar', DW_PROGRESS_VAR, u(0)])
        else if (c.kind >= 12 && c.kind <= 14) code.push(...scenes.tuto(c.kind, e.at.z), ['setflag', DW_PUZZLE + c.kind - 2]) // gardien montré
      }
      const move = eventMove(e)
      if (move) {
        const to = l.cell(move)
        code.push(['lockall'], ['dsdw', 2, to.x, to.y], ['releaseall'])
      }
      code.push(['end'])
      next = scripts.add(code)
    }
    trigger({ x, y }, next)
  }

  // ---- ascenseurs ----
  for (const ride of distortionRides(rom, l).lifts) trigger(ride, liftScript(zone, ride, scripts, done, scenes.cyrus(ride)))

  // ---- passage à pied entre le dernier étage et la salle du légendaire : la case d'arrivée de l'un sert de départ ----
  for (const [other, id] of exits(rom, zone)) {
    const mine = exits(rom, other)[0]
    const back = mine && landing(other, mine[1])
    if (!back) continue
    const code: IrInstr[] = id === 2 ? [['compare_var_to_value', DW_PROGRESS_VAR, 10], ['goto_if', 0, done]] : []
    trigger(back, scripts.add([...code, ...call(id), ['end']]))
    // le même passage, connu du parcours à pied
    const there = landing(zone, id)
    if (there) rides.push({ ...back, zone: other, tx: there.x, ty: there.y, need: id === 2 ? [[5, 10]] : [] })
  }

  // ---- trous à rochers ----
  for (const fall of dw.falls.filter((f) => f.zone === zone)) {
    const back = scripts.add([0, 1, 2].flatMap((k): IrInstr[] => [['compare_var_to_value', RESULT, k], ['goto_if', EQ, scripts.add([['clearflag', DW_PUZZLE + 3 + k], ['end']])]]).concat([['end']]))
    let code: IrInstr[]
    if (PIT_SCRIPT[fall.flag]) {
      const solved = scripts.add([['setflag', DW_SOLVED], ['end']])
      const all = scripts.add([...has(DW_PUZZLE + 6, false, done), ...has(DW_PUZZLE + 7, false, done), ...has(DW_PUZZLE + 8, false, done), ['goto', solved]])
      const sink = [0, 1, 2].map((k) => scripts.add([['setflag', DW_ROCK_DONE + k], ['clearflag', DW_PUZZLE + 3 + k], ['setflag', DW_PUZZLE + fall.flag], ['lockall'], ...call(PIT_SCRIPT[fall.flag]), ['releaseall'], ['goto', all]]))
      code = [...has(DW_PUZZLE + fall.flag, true, back), ...[0, 1, 2].flatMap((k): IrInstr[] => [['compare_var_to_value', RESULT, k], ['goto_if', EQ, sink[k]]]), ['end']]
    } else if (fall.flag === -1) code = [['goto', back]] // mauvais puits : le rocher remonte
    else code = [...[0, 1, 2].flatMap((k): IrInstr[] => [['compare_var_to_value', RESULT, k], ['goto_if', EQ, scripts.add([['setflag', DW_PUZZLE + 3 + k], ['end']])]]), ['end']]
    // 1 : jamais lancé en marchant, seulement par la scène quand un rocher arrive
    trigger(l.cell({ x: fall.x, y: l.floorY, z: fall.z }, -1), scripts.add(code), 1) // RESULT : le rocher tombé (0 à 2)
  }

  // ---- cascade : en surfant vers elle, on change d'étage ----
  for (const j of l.dw.jumps.filter((j) => j.script && j.zone !== undefined)) {
    const to = sinnohMapId(j.zone!)
    trigger(j, scripts.add([['lockall'], ['dsdw', 1, j.zone! > zone ? 0 : 1, 0], ['fadescreen', 1], ['dsprewarp'], ['warpstay', to.group, to.index, 255, j.tx, j.ty], ['dsarrive', 3], ['fadescreen', 0], ['releaseall'], ['end']]), 1)
  }
  return { objects, coords, signs, sprites, rides }
}

function liftScript(zone: number, ride: LiftRide, scripts: Scripts, done: number, after: IrInstr[]): number {
  const code: IrInstr[] = ride.need.flatMap(([kind, n]) => has(n, kind === DW_NEED_CLEAR, done))
  code.push(['lockall'], ['dsdw', 1, ride.up ? 1 : 0, 0])
  code.push(...ride.set.map((n) => platform(n, true)), ...ride.clear.map((n) => platform(n, false)))
  if (ride.zone === zone) code.push(['dsdw', 2, ride.tx, ride.ty])
  else {
    const id = sinnohMapId(ride.zone)
    code.push(['fadescreen', 1], ['dsprewarp'], ['warpstay', id.group, id.index, 255, ride.tx, ride.ty], ['dsarrive', 1], ['fadescreen', 0])
  }
  const end = scripts.add([['releaseall'], ['end']])
  // scène jouée une seule fois à l'arrivée : son drapeau (première instruction) la saute ensuite
  if (after.length) code.push(...has(after[0][1], true, end), ...after.slice(1))
  code.push(['goto', end])
  return scripts.add(code)
}
