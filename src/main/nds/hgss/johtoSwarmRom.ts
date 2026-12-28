// Épidémies de HeartGold : la table des lieux (20 paires carte, sorte) est dans le code. On la trouve par sa forme :
// chaque carte a une table de rencontres dont l'espèce d'épidémie de cette sorte existe.
import { readZoneHeaders } from '../gen4/gen4Maps'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readMainCode } from './hgssRom'
import { HGSS_WILD_SIZE, hgssWildPath, parseHgssWild } from './hgssWild'

/** kind : 0 herbes, 1 surf, 2 pêche. */
export interface SwarmSpot { zone: number; kind: 0 | 1 | 2; species: number }

const COUNT = 20

export function parseSwarmTable(b: Buffer, speciesAt: (zone: number, kind: number) => number): SwarmSpot[] | null {
  for (let at = 0; at + COUNT * 4 <= b.length; at += 2) {
    const out: SwarmSpot[] = []
    for (let i = 0; i < COUNT; i++) {
      const zone = b.readUInt16LE(at + i * 4)
      const kind = b.readUInt16LE(at + i * 4 + 2)
      if (!zone || kind > 2 || out.some((o) => o.zone === zone)) break
      const species = speciesAt(zone, kind)
      if (!species) break
      out.push({ zone, kind: kind as 0 | 1 | 2, species })
    }
    if (out.length === COUNT && new Set(out.map((o) => o.kind)).size === 3) return out
  }
  return null
}

const found = new WeakMap<NdsRom, SwarmSpot[] | null>()

export function findSwarmTable(rom: NdsRom): SwarmSpot[] | null {
  const had = found.get(rom)
  if (had !== undefined) return had
  const zones = readZoneHeaders(rom)
  const wild = rom.narc(hgssWildPath(rom))
  const species = (zone: number, kind: number): number => {
    const file = wild[zones[zone]?.wild ?? -1]
    if (!file || file.length !== HGSS_WILD_SIZE) return 0
    const s = parseHgssWild(file, 'jour').swarm
    const n = [s.land, s.water, s.fish][kind]
    return n <= 493 ? n : 0
  }
  let table = parseSwarmTable(readMainCode(rom), species)
  for (let id = 0; !table && id < overlayCount(rom); id++) {
    try {
      table = parseSwarmTable(readOverlay(rom, id), species)
    } catch {
      // module illisible : on passe au suivant
    }
  }
  found.set(rom, table)
  return table
}
