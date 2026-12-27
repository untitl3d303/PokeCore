// 7e arène dessinée à plat : des têtes de statues d'étages différents se touchent ou se recouvrent. Le bord de chacune est
// fermé tant que le joueur est à cet étage, sinon il passerait de l'une à l'autre sans prendre de statue.
import type { CoordEvent } from '../../../shared/mapEvents'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { UNYS_STATUE_TIER } from '../../../shared/unysRunStatues'
import type { NdsRom } from '../ndsRom'
import { readStatues, statueMoves, statuePlaces } from './unysStatues'

const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DIRS = Object.keys(STEP) as Dir[]
const NOTHING = 25701 * 0x10000 // adresse à nous : ne fait rien, le pas n'a pas lieu
const ADDED = 2 // étages dont le sol est posé par le code du jeu

/** Cases d'une tête : celles de la carte autour de la place, ou les plateaux ajoutés qui la portent. */
function headCells(rom: NdsRom, map: { width: number; collision: number[] }, p: { tier: number; x: number; z: number }): Set<number> {
  const at = (x: number, z: number): number => z * map.width + x
  const out = new Set<number>()
  if (p.tier >= ADDED) {
    const plates = readStatues(rom).plates
    const big = plates.find((q) => q.width > 1 && p.x >= q.x && p.x < q.x + q.width && p.z >= q.z && p.z < q.z + q.depth)
    if (!big) throw new Error(`statue sans plateau : ${p.x},${p.z}`)
    for (const q of [big, ...plates.filter((k) => k.width === 1 && k.x === p.x && k.z + k.depth >= big.z && k.z <= big.z + big.depth)])
      for (let i = 0; i < q.width * q.depth; i++) out.add(at(q.x + (i % q.width), q.z + Math.floor(i / q.width)))
    return out
  }
  const queue = [at(p.x, p.z)]
  for (const i of queue) {
    if (out.has(i) || map.collision[i] === 1) continue
    out.add(i)
    for (const d of DIRS) queue.push(i + STEP[d][0] + STEP[d][1] * map.width)
  }
  return out
}

/** `map` : la carte telle que lue ; `flat` : sa collision une fois à plat. */
export function unysStatueEdges(rom: NdsRom, map: { width: number; collision: number[] }, flat: number[]): { coords: CoordEvent[]; scripts: Record<string, IrInstr[]> } {
  const coords: CoordEvent[] = []
  for (const p of statuePlaces(statueMoves(rom))) {
    const cells = headCells(rom, map, p)
    for (const i of cells)
      for (const d of DIRS) {
        const to = i + STEP[d][0] + STEP[d][1] * map.width
        if (cells.has(to) || flat[to] === 1) continue
        coords.push({ x: i % map.width, y: Math.floor(i / map.width), trigger: UNYS_STATUE_TIER, value: p.tier, script: ROM_BASE + NOTHING, push: d })
      }
  }
  return { coords, scripts: { [String(NOTHING)]: [['end']] } }
}
