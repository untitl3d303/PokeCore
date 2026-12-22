// Monde Distorsion : où mènent les ascenseurs (d'un étage à l'autre) et les dalles mobiles, et à quelle condition.
import { DW_NEED_CLEAR, DW_NEED_SET, DW_NO_PLATFORM, DW_PLATFORM, DW_PLATFORM_START, DW_PUZZLE, DW_SOLVED, type DwRide, type Spot } from '../../../shared/distortion'
import type { NdsRom } from '../ndsRom'
import { readDistortion, type DwEvent, type Lift } from './gen4DistortionData'
import { distortionLayout, type Layout } from './gen4DistortionMap'
import { readZoneHeaders } from './gen4Maps'

export interface LiftRide extends DwRide { set: number[]; clear: number[]; up: boolean }

// En plus des drapeaux de leur trajet, trois ascenseurs en rangent d'autres (numéro de trajet -> levés, baissés).
const ALSO: Record<number, [number[], number[]]> = { 10: [[], [5]], 11: [[6], [3, 5]], 13: [[3], [4]] }

const JUMP_ACTION = 117 // sauts de trois cases : nord, sud, ouest, est
const JUMPS: [number, number][] = [[0, -3], [0, 3], [-3, 0], [3, 0]]

/** Où un évènement de case emmène le joueur ; null s'il ne le déplace pas. */
export function eventMove(e: DwEvent): Spot | null {
  const at = { x: e.at.x, y: e.at.y, z: e.at.z }
  let moved = false
  for (const c of e.cmds) {
    const u = (i: number): number => (c.args.length >= i * 2 + 2 ? c.args.readUInt16LE(i * 2) : 0)
    const s = (i: number): number => (c.args.length >= i * 2 + 2 ? c.args.readInt16LE(i * 2) : 0)
    if (c.kind === 1 && u(1)) {
      at.x += s(3)
      at.y += s(4)
      at.z += s(5)
      moved = true
    } else if (c.kind === 0 && u(0) === 0xff && u(2) >= JUMP_ACTION && u(2) < JUMP_ACTION + 4) {
      at.x += JUMPS[u(2) - JUMP_ACTION][0]
      at.z += JUMPS[u(2) - JUMP_ACTION][1]
      moved = true
    }
  }
  return moved ? at : null
}

function liftRide(rom: NdsRom, l: Layout, lift: Lift): LiftRide {
  const dw = readDistortion(rom)
  const to = { ...lift.at }
  const set = [...(ALSO[lift.path]?.[0] ?? [])]
  const clear = [...(ALSO[lift.path]?.[1] ?? [])]
  for (let n: number = lift.path; n < dw.paths.length; n = dw.paths[n].next) {
    const p = dw.paths[n]
    to.x += p.to.x
    to.y += p.to.y
    to.z += p.to.z
    if (p.set !== DW_NO_PLATFORM) set.push(p.set)
    if (p.clear !== DW_NO_PLATFORM) clear.push(p.clear)
  }
  const headers = readZoneHeaders(rom)
  const floor = [...dw.maps.values()].find((m) => m.offset.y + 1 === to.y)
  const zone = floor?.zone ?? l.data.zone
  const dest = zone === l.data.zone ? l : distortionLayout(rom, headers[zone])!
  const need: [number, number][] = []
  if (lift.flag !== DW_NO_PLATFORM) need.push([DW_PLATFORM_START.includes(lift.flag) ? DW_NEED_CLEAR : DW_NEED_SET, DW_PLATFORM + lift.flag])
  // la dernière descente n'ouvre qu'une fois l'énigme finie (les dalles qui y mènent apparaissent alors)
  if (headers[zone].name === 'D34R0109' && lift.at.y > to.y) need.push([DW_NEED_SET, DW_SOLVED])
  return { ...l.cell(lift.at), zone, ...target(dest.cell(to)), need, set, clear, up: to.y > lift.at.y }
}

const target = (c: { x: number; y: number }): { tx: number; ty: number } => ({ tx: c.x, ty: c.y })

export function distortionRides(rom: NdsRom, l: Layout): { lifts: LiftRide[]; all: DwRide[] } {
  const lifts = l.data.lifts.filter((lift) => lift.dir < 2).map((lift) => liftRide(rom, l, lift)) // 2 : simple dalle, pas un ascenseur
  const moves = l.data.events.flatMap((e): DwRide[] => {
    const to = eventMove(e)
    if (!to) return []
    const need: [number, number][] = e.cond >= 3 && e.cond <= 5 ? [[e.cond, e.value]] : e.cond === 1 || e.cond === 2 ? [[e.cond === 2 ? DW_NEED_SET : DW_NEED_CLEAR, DW_PUZZLE + e.value]] : []
    return [{ ...l.cell(e.at), zone: l.data.zone, ...target(l.cell(to)), need }]
  })
  return { lifts, all: [...lifts.map(({ x, y, zone, tx, ty, need }) => ({ x, y, zone, tx, ty, need })), ...moves] }
}
