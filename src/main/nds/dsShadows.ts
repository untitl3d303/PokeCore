// Ombres particulières de certains monstres (ceux qui volent, ceux qui n'en ont pas) : petite table du code de combat.
// Trouvée par sa forme dans le module qui contient le nom de son fichier source, jamais par adresse.
import { DS_SHADOW, type DsShadow } from '../../shared/dsStage'
import { overlayCount, readOverlay } from './ndsOverlay'
import type { NdsRom } from './ndsRom'

const NAME = Buffer.from('btlv_mcss.c\0', 'latin1')
const LIKELY = 168 // module essayé en premier ; les autres ensuite

// Ligne de 8 octets : numéro (14 bits) + face (1 bit) + ombre visible (1 bit), décalages x et z, rotation.
interface Row {
  num: number
  front: boolean
  shadow: DsShadow | null
}

function row(b: Buffer, o: number): Row | null {
  const h = b.readUInt16LE(o)
  const num = h & 0x3fff
  const x = b.readInt16LE(o + 2) / 4096
  const z = b.readInt16LE(o + 4) / 4096
  if (num < 1 || num > 649 || x > 0 || x < -1 || z >= 0 || z < -3) return null
  return { num, front: ((h >> 14) & 1) === 1, shadow: h >> 15 ? { x, z, rot: b.readUInt16LE(o + 6) } : null }
}

export function findShadowTable(b: Buffer): Row[] {
  let best: Row[] = []
  for (let o = 0; o + 8 <= b.length; o += 4) {
    const rows: Row[] = []
    for (let p = o; p + 8 <= b.length; p += 8) {
      const r = row(b, p)
      if (!r || (rows.length && r.num < rows[rows.length - 1].num)) break
      rows.push(r)
    }
    if (rows.length > best.length) best = rows
  }
  return best.length >= 20 ? best : []
}

const cache = new WeakMap<NdsRom, Row[]>()

function table(rom: NdsRom): Row[] {
  let t = cache.get(rom)
  if (t) return t
  t = []
  try {
    const n = overlayCount(rom)
    for (const id of [LIKELY, ...Array.from({ length: n }, (_, i) => i).filter((i) => i !== LIKELY)]) {
      const b = id < n ? readOverlay(rom, id) : null
      if (!b?.includes(NAME)) continue
      t = findShadowTable(b)
      break
    }
  } catch (e) {
    console.error('ROM DS, ombres :', e)
  }
  cache.set(rom, t)
  return t
}

/** Ombre d'un monstre ; null = aucune. */
export function dsShadow(rom: NdsRom, num: number, back: boolean): DsShadow | null {
  const r = table(rom).find((x) => x.num === num && x.front === !back)
  return r ? r.shadow : DS_SHADOW
}
