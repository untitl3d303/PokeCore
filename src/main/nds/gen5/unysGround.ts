// Ce qu'il y a sous le joueur à Unys : la case de la ROM (herbe sombre...) et le décor de combat qui va avec.
import type { UnysSeason } from '../../../shared/unysSeason'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Layers, type Gen5Tile } from './gen5Land'
import { unysFrame, unysZones } from './unysMap'
import { whiteZone } from './gen5Version'
import { DARK_KINDS, GRASS_KINDS, isWaterTile } from './unysTiles'

const LAST_TERRAIN = 19 // terrains de combat de la ROM
const KINDS = 10 // terrains différents, au moins, dans la vraie table
const PLAIN = 4 // celui d'un sol ordinaire

/** Table (sorte de case, terrain de combat) : retrouvée par les herbes, qui s'y suivent et donnent toutes le même terrain. */
export function findGroundTables(b: Buffer): Map<number, number>[] {
  const out: Map<number, number>[] = []
  const herbs = GRASS_KINDS.filter((k) => k < 0x10).sort((x, y) => x - y)
  for (let o = 0; o + herbs.length * 2 <= b.length; o++) {
    if (!herbs.every((k, i) => b[o + i * 2] === k && b[o + i * 2 + 1] === b[o + 1]) || !b[o + 1] || b[o + 1] > LAST_TERRAIN) continue
    const table = new Map<number, number>()
    const row = (at: number): boolean => {
      if (at < 0 || at + 2 > b.length || table.has(b[at]) || b[at + 1] > LAST_TERRAIN || (!b[at] && !b[at + 1])) return false
      table.set(b[at], b[at + 1])
      return true
    }
    // les sortes de cases vont en croissant : la table s'arrête quand l'ordre casse
    for (let at = o; (at === o || b[at] > b[at - 2]) && row(at); at += 2);
    for (let at = o - 2; at >= 0 && b[at] < b[at + 2] && row(at); at -= 2);
    if (table.size >= 20 && new Set(table.values()).size >= KINDS) out.push(table)
  }
  return out
}

const cache = new WeakMap<NdsRom, Map<number, number>>()

export function readGroundTable(rom: NdsRom): Map<number, number> {
  let got = cache.get(rom)
  if (got) return got
  const { main, overlays } = readGen5Modules(rom)
  const hits = [main, ...overlays].flatMap((m) => findGroundTables(m.data))
  if (hits.length !== 1) throw new Error(`terrains de combat : ${hits.length} tables possibles au lieu d'une`)
  cache.set(rom, (got = hits[0]))
  return got
}

/** Case de la ROM en (x, y) de la carte jouée ; l'eau seulement si on y est. */
export function unysTileAt(rom: NdsRom, zone: number, season: UnysSeason, x: number, y: number, water: boolean): Gen5Tile | null {
  const f = unysFrame(rom, zone, season)
  const b = f.blocks.find((k) => x >= (k.bx - f.x0) * f.side && x < (k.bx - f.x0 + 1) * f.side && y >= (k.bz - f.z0) * f.side && y < (k.bz - f.z0 + 1) * f.side)
  if (!b) return null
  const layers = readGen5Layers(rom, b.land)
  const n = Math.sqrt(layers[0]?.length ?? 0)
  const i = (y - (b.bz - f.z0) * f.side) * n + x - (b.bx - f.x0) * f.side
  const open = layers.map((l) => l[i]).filter((t) => t && (isWaterTile(t) ? water : !t.blocked))
  return open[open.length - 1] ?? null
}

export const isDarkGrass = (t: Gen5Tile | null): boolean => !!t && DARK_KINDS.includes(t.kind)

/** Décor de combat de la zone (type de lieu) et terrain sous le joueur. */
export const unysBattleGround = (rom: NdsRom, zone: number, tile: Gen5Tile | null): { bg: number; terrain: number } => ({
  bg: (unysZones(rom)[whiteZone(zone)].flags >> 5) & 31,
  terrain: tile ? readGroundTable(rom).get(tile.kind) ?? 0 : PLAIN
})
