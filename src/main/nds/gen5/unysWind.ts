// Vent de l'arène de Parsemille (zone 108) : la grille du code dit où l'on est à l'abri ; chaque case à découvert a sa
// chute toute calculée, jusqu'au prochain obstacle ou jusqu'à un dresseur, qui se bat alors.
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysBeaten } from '../../../shared/unysFlags'
import type { UnysWind } from '../../../shared/unysWind'
import type { NdsRom } from '../ndsRom'
import { readGen5Events } from './gen5Events'
import { readGen5Modules } from './gen5Code'
import { unysZones } from './unysMap'

export const WIND_GYM = 108
const SCRIPTS = 25400 * 0x10000
const [ROWS, COLUMNS] = [51, 23]
const [FREE, WALL, START, CANNON, SHELTER] = [0, 1, 2, 3, 4]
const PLAYER = 255
const FALL = 6 // images par case
const CANNON_FALL = 4
// « ! » puis quatre pas sur place avant d'être emporté (octets de déplacement du moteur)
const ALARM: IrInstr[] = [['u_move', PLAYER, 0x62, 0x29, 0x29, 0x29, 0x29], ['u_moved']]
const CANNON_ROW = 50
const TRAINERS = 3000

/** Grille de mots de 32 bits valant 0 à 4, aux colonnes de bord vides, avec un canon et un départ de trois cases. */
export function findWindGrids(b: Buffer): number[][] {
  const n = ROWS * COLUMNS
  const out: number[][] = []
  let from = 0
  for (let o = 0; o + 4 <= b.length + 4; o += 4) {
    if (o + 4 <= b.length && b.readUInt32LE(o) <= SHELTER) continue
    const length = (o - from) / 4
    for (let k = from; length >= n && k + n * 4 <= o; k += 4) {
      const grid = Array.from({ length: n }, (_, i) => b.readUInt32LE(k + i * 4))
      const sides = Array.from({ length: ROWS }, (_, r) => r).every((r) => !grid[r * COLUMNS] && !grid[r * COLUMNS + COLUMNS - 1])
      const count = (v: number): number => grid.filter((g) => g === v).length
      if (sides && count(CANNON) === 1 && count(START) === 3 && count(WALL) > 50 && count(SHELTER) > 20) out.push(grid)
    }
    from = o + 4
  }
  return out
}

const cache = new WeakMap<NdsRom, number[]>()
export function readWindGrid(rom: NdsRom): number[] {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap(({ data }) => findWindGrids(data))
  if (found.length !== 1) throw new Error(`grille du vent : ${found.length} au lieu d'une`)
  cache.set(rom, (got = found[0]))
  return got
}

/** `entry` : script d'un dresseur de la zone. */
export function unysWind(rom: NdsRom, width: number, entry: (script: number) => number): { wind: UnysWind; scripts: Record<string, IrInstr[]> } {
  const grid = readWindGrid(rom)
  const kind = (x: number, y: number): number => (x < 0 || x >= COLUMNS ? WALL : grid[y * COLUMNS + x] ?? WALL)
  const npcs = readGen5Events(rom, unysZones(rom)[WIND_GYM]).npcs.flatMap((n) => (n.pos.rail ? [] : [{ x: n.pos.x, y: n.pos.z, script: n.script }]))
  const wind: UnysWind = { width, start: [], open: [], gusts: {}, cannon: {} }
  const scripts: Record<string, IrInstr[]> = {}
  const begin: IrInstr[] = [['u_begin', WIND_GYM, 0, 0], ['lockall']]
  const finish: IrInstr[] = [['releaseall'], ['u_finish'], ['end']]
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) {
    const [at, k] = [y * width + x, kind(x, y)]
    const key = SCRIPTS + y * COLUMNS + x
    if (k === START) wind.start.push(at)
    if (k === CANNON) {
      scripts[String(key)] = [...begin, ...ALARM, ['u_slide', PLAYER, x, CANNON_ROW, (CANNON_ROW - y) * CANNON_FALL], ...finish]
      wind.cannon[at] = ROM_BASE + key
    }
    if (k === SHELTER || k === CANNON) continue // ailleurs le temps passe, même derrière un pare-vent
    wind.open.push(at)
    let to = y
    while (kind(x, to + 1) === FREE && !npcs.some((n) => n.x === x && n.y === to + 1)) to++
    if (k !== FREE || to === y) continue
    const foe = npcs.find((n) => n.x === x && n.y === to + 1 && n.script >= TRAINERS && n.script < TRAINERS + 1000)
    const fight = foe ? entry(foe.script) : 0
    const after = SCRIPTS + ROWS * COLUMNS + y * COLUMNS + x
    scripts[String(key)] = [...begin, ...ALARM, ['u_slide', PLAYER, x, to, (to - y) * FALL], ...(fight ? ([['u_pushflag', unysBeaten(foe!.script - TRAINERS)], ['u_pop', 0xf000], ['compare_var_to_value', 0xf000, 1], ['goto_if', 1, ROM_BASE + after], ['goto', fight]] as IrInstr[]) : finish)]
    if (fight) scripts[String(after)] = finish
    wind.gusts[at] = ROM_BASE + key
  }
  return { wind, scripts }
}
