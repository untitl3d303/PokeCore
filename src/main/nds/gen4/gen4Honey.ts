// Arbres à Miel de Platine : repérés par leur modèle de décor (nom lu dans la ROM), et tables de rencontre.
import { modelName } from './gen4TileAnim'
import { ARCHIVES, readMatrix, readZoneHeaders } from './gen4Maps'
import { readZone, zoneBlocks } from './gen4Zone'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'

export interface HoneyTree {
  zone: number
  x: number // case de droite du tronc, dans la carte de la zone
  y: number // rangée du bas du tronc
}

export const HONEY_SCRIPT = 2008 // script commun joué devant un arbre
const MODELS = 'fielddata/build_model/build_model.narc'
const TREE = 'treeeff'
const PROP = 48
const BLOCK = 32
const TABLES = 'arc/encdata_ex.narc'
const FIRST_TABLE = 2 // groupes A (courant), B (rare) et C (Goinfrex), six espèces chacun

const cache = new WeakMap<NdsRom, HoneyTree[]>()

/** Les arbres, dans l'ordre des zones (un seul par emplacement). */
export function honeyTrees(rom: NdsRom): HoneyTree[] {
  let out = cache.get(rom)
  if (out) return out
  out = []
  cache.set(rom, out)
  if (isHgss(rom)) return out
  const model = rom.narc(MODELS).findIndex((b) => modelName(b) === TREE)
  const lands = rom.narc(ARCHIVES.land)
  const places = new Set<string>()
  for (const zone of readZoneHeaders(rom)) {
    let blocks: ReturnType<typeof zoneBlocks>
    try {
      blocks = zoneBlocks(readMatrix(rom, zone.matrix), zone.id)
    } catch {
      continue
    }
    for (const block of blocks) {
      const b = lands[block.land]
      const [tiles, props] = [0, 4].map((o) => b.readUInt32LE(o))
      for (let o = 16 + tiles; o + PROP <= 16 + tiles + props; o += PROP) {
        if (b.readUInt32LE(o) !== model) continue
        const at = (axis: number, corner: number): number => Math.floor(corner * BLOCK + BLOCK / 2 + b.readInt32LE(o + axis) / 4096 / 16)
        const [tx, tz] = [at(4, block.x), at(12, block.z)]
        if (places.has(`${tx},${tz}`)) continue
        places.add(`${tx},${tz}`)
        const map = readZone(rom, zone)
        out.push({ zone: zone.id, x: tx - map.originX, y: tz - map.originZ })
      }
    }
  }
  return out
}

/** Espèce d'un emplacement (0 à 5) d'un groupe (1 à 3). */
export const honeySpecies = (rom: NdsRom, group: number, slot: number): number => rom.narc(TABLES)[FIRST_TABLE + group - 1]?.readUInt32LE(slot * 4) ?? 0
