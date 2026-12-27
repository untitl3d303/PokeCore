// Taches d'Unys : les réglages du jeu (rythme, chance, voisinage, objets), retrouvés par leur structure dans le code de
// la ROM, où ils se suivent : pas et chance, éclats, sortes (terre ou eau), pierres, voisinage, zones à éclats.
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'

export interface Gen5Phenomena {
  steps: [every: number, chance: number][] // par réglage de la zone : tous les n pas, chance sur cent
  search: [left: number, right: number, up: number, down: number][] // tout autour, puis quatre demi-voisinages
  shards: number[]
  stones: number[]
  shardZones: number[]
}

const REACH = 5 // lignes du tableau des voisinages
const [SHARDS, KINDS, STONES, ZONES] = [4, 10, 10, 15]

const isSearch = (b: Buffer, o: number): boolean => {
  const n = b.readInt8(o + 1)
  if (n < 2 || n > 10) return false
  const rows = [-n, n, -n, n, 0, n, -n, n, -n, 0, -n, n, -n, n, -n, 0, -n, n, 0, n]
  return rows.every((v, i) => b.readInt8(o + i) === v)
}

export function findGen5Phenomena(b: Buffer): Gen5Phenomena[] {
  const found: Gen5Phenomena[] = []
  const before = 6 + SHARDS * 2 + KINDS + STONES * 2
  for (let o = before; o + REACH * 4 + ZONES * 2 <= b.length; o++) {
    if (!isSearch(b, o)) continue
    const at = o - before
    const u16 = (from: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt16LE(from + i * 2))
    found.push({
      steps: [0, 1, 2].map((i): [number, number] => [b[at + i * 2], b[at + i * 2 + 1]]),
      shards: u16(at + 6, SHARDS),
      stones: u16(o - STONES * 2, STONES),
      search: Array.from({ length: REACH }, (_, r) => [0, 1, 2, 3].map((i) => b.readInt8(o + r * 4 + i)) as [number, number, number, number]),
      shardZones: u16(o + REACH * 4, ZONES)
    })
  }
  return found
}

const cache = new WeakMap<NdsRom, Gen5Phenomena>()

export function readGen5Phenomena(rom: NdsRom): Gen5Phenomena {
  let got = cache.get(rom)
  if (got) return got
  const { main, overlays } = readGen5Modules(rom)
  const hits = [main, ...overlays].flatMap((m) => findGen5Phenomena(m.data))
  if (hits.length !== 1) throw new Error(`taches : ${hits.length} tables possibles au lieu d'une`)
  cache.set(rom, (got = hits[0]))
  return got
}
