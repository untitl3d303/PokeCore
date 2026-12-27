// Cases d'Unys traduites pour la scène de carte, qui parle en comportements GBA (comme nds/gen4/sinnohTiles).
import { DS_SNOW, DS_SURF_UNDER } from '../../../shared/sinnohField'
import { LONG_GRASS } from '../../../shared/stepFxRules'
import { DARK_GRASS } from '../../../shared/unysWild'
import type { Tile } from '../gen4/gen4Tiles'
import type { Cell } from '../gen4/sinnohTiles'
import type { Gen5Tile } from './gen5Land'

const WATER = 2 // drapeaux de case de la ROM
const WILD = 4
const LAND_WILD = 1 << 9
const WATER_WILD = (2 << 9) | (2 << 12)
const [N, S, W, E] = [1, 2, 4, 8]

const DARK_WILD = DARK_GRASS << 9
/** Herbe sombre : ses propres rencontres, parfois à deux. */
export const DARK_KINDS = [0x06, 0x07, 0x09, 0x22]
const GRASS = [0x04, 0x05, 0x06, 0x07, 0x21, 0x22] // simple et sombre, trois dessins chacune
const TALL = [0x08, 0x09]
export const GRASS_KINDS = [...GRASS, ...TALL]
const EDGES = [0x41, 0x44] // rives : un mur à pied, l'eau commence là
const WATERFALL = 0x40
const CLOSED: Record<number, number> = { 0x51: E, 0x52: W, 0x53: N, 0x54: S, 0x55: N | E, 0x56: N | W, 0x57: S | E, 0x58: S | W }
const LOOKS: Record<number, number> = {
  0x02: 0x16, 0x17: 0x16, // flaques
  0x14: 0x17, 0x15: 0x17, // eau peu profonde
  0x0b: 0x21, 0x0c: 0x21, 0x19: 0x21, 0x23: 0x21, // sables
  0x0e: DS_SNOW, 0x0f: DS_SNOW,
  0x10: 0x23, 0x18: 0x23 // glace : on glisse
}

export const PC_CLASS = 0xd6
export const COUNTER_CLASS = 0xd4

const SEABED = 0x9c // fond des Ruines des Abysses : marqué « eau », mais on y marche

export const isWaterTile = (t: Gen5Tile): boolean => ((t.flags & WATER) !== 0 && !t.blocked && t.kind !== SEABED) || EDGES.includes(t.kind) || t.kind === WATERFALL

/** Une case à une seule couche. */
export function unysCell(t: Gen5Tile | null): Cell {
  const out: Cell = { coll: 1, attr: 0, ledge: 0, closed: 0 }
  if (!t) return out
  if (t.kind === WATERFALL) return { ...out, coll: 2, attr: 0x13 }
  if (isWaterTile(t)) return { ...out, coll: 2, attr: 0x15 | (t.flags & WILD ? WATER_WILD : 0) }
  if (t.kind >= 0x72 && t.kind <= 0x75) return { ...out, ledge: t.kind - 0x71, attr: 0x38 + t.kind - 0x72 } // est, ouest, nord, sud
  if (t.blocked) return out
  out.coll = 0
  out.closed = CLOSED[t.kind] ?? 0
  const wild = DARK_KINDS.includes(t.kind) ? DARK_WILD : LAND_WILD
  if (GRASS.includes(t.kind)) return { ...out, coll: 3, attr: 0x02 | wild }
  if (TALL.includes(t.kind)) return { ...out, coll: 3, attr: LONG_GRASS | wild }
  out.attr = LOOKS[t.kind] ?? (t.flags & WILD ? 0x08 : 0)
  if (t.flags & WILD) out.attr |= LAND_WILD
  return out
}

/** Les couches d'une case : leur sol et leur hauteur, dans l'ordre du fichier. */
export type Stack = { tile: Gen5Tile; h: number }[]

export interface UnysCell {
  cell: Cell
  heights: number[] // croissantes ; deux = un pont et ce qui passe dessous
  tile: Tile | null // au format des hauteurs de Sinnoh (relief)
}

const DECK = 16
const BRIDGE = 0x71 // « pont » pour relief()
const PLAIN = 0

/** Deux couches libres et écartées : le pont (on marche dessus), l'eau dessous reste accessible en Surf. */
export function unysStack(stack: Stack | null): UnysCell {
  if (!stack?.length) return { cell: unysCell(null), heights: [], tile: null }
  const open = stack.filter((l) => !l.tile.blocked || isWaterTile(l.tile)).sort((a, b) => a.h - b.h)
  const low = open[0] ?? stack[0]
  const high = open[open.length - 1] ?? low
  if (high.h - low.h < DECK) return { cell: unysCell(high.tile), heights: [high.h], tile: { blocked: open.length === 0, kind: PLAIN } }
  const cell = unysCell(high.tile)
  if (isWaterTile(low.tile)) cell.attr |= DS_SURF_UNDER
  return { cell, heights: [low.h, high.h], tile: { blocked: false, kind: BRIDGE } }
}

const CLIFF = 20 // écart de hauteur que le jeu refuse de franchir

/** Falaise sans mur : un côté fermé entre deux cases à pied trop écartées en hauteur. */
export function closeCliffs(cells: UnysCell[], width: number): void {
  const onFoot = (c: UnysCell | undefined): boolean => !!c && (c.cell.coll === 0 || c.cell.coll === 3) && c.heights.length > 0
  cells.forEach((a, i) => {
    if (!onFoot(a)) return
    const look = (j: number, side: number): void => {
      const b = cells[j]
      if (onFoot(b) && a.heights.every((p) => b.heights.every((q) => Math.abs(p - q) >= CLIFF))) a.cell.closed |= side
    }
    if (i % width < width - 1) look(i + 1, E)
    look(i + width, S)
  })
}
