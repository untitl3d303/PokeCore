// Séquences 3D courtes : leurs fiches dans a/1/1/8 (36 octets), leurs modèles, animations et particules dans a/1/1/6.
// La table « objet tenu en main -> séquence » est dans un module du code, trouvée par sa forme.
import type { CutinData } from '../../../shared/unysCutin'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'

const CARDS = 'a/1/1/8'
const RESOURCES = 'a/1/1/6'
const CARD = 36
const ITEMS = 31
// objets forcément présents dans la table : les deux pierres des dragons, la bicyclette, les pointeaux
const KNOWN = [616, 617, 450, 628]

const cache = new WeakMap<NdsRom, Map<number, number>>()

export function cutinItems(rom: NdsRom): Map<number, number> {
  let got = cache.get(rom)
  if (got) return got
  const count = rom.narc(CARDS).length
  const hits: Map<number, number>[] = []
  for (const { data } of readGen5Modules(rom).overlays) {
    for (let o = 0; o + ITEMS * 4 <= data.length; o += 2) {
      const table = new Map<number, number>()
      for (let i = 0; i < ITEMS; i++) {
        const [item, effect] = [data.readUInt16LE(o + i * 4), data.readUInt16LE(o + i * 4 + 2)]
        if (item < 1 || item > 700 || effect >= count) break
        table.set(item, effect)
      }
      if (table.size === ITEMS && KNOWN.every((n) => table.has(n))) hits.push(table)
    }
  }
  if (hits.length !== 1) throw new Error(`séquences 3D : ${hits.length} tables d'objets`)
  cache.set(rom, (got = hits[0]))
  return got
}

/** La séquence `id`, ou celle de l'objet `id` si `byItem` ; null si elle n'existe pas. */
export function readGen5Cutin(rom: NdsRom, id: number, byItem = false): CutinData | null {
  const n = byItem ? cutinItems(rom).get(id) : id
  const card = n === undefined ? undefined : rom.narc(CARDS)[n]
  if (!card || card.length !== CARD) return null
  const u16 = (o: number): number => card.readUInt16LE(o)
  const files = rom.narc(RESOURCES)
  const file = (i: number): Uint8Array => new Uint8Array(unpacked(files[i]))
  const list = (o: number): Uint8Array[] => [0, 2, 4, 6].map((k) => u16(o + k)).filter((i) => i !== 0xffff).map(file)
  const units = [0, 1].flatMap((k) => (u16(8 + k * 2) === 0xffff ? [] : [{ model: file(u16(8 + k * 2)), anims: list(16 + k * 8) }]))
  const particles = card.readUInt32LE(0)
  return { units, particles: particles === 0xffff ? null : file(particles), particleDelay: [u16(4), u16(6)], dim: !!u16(32) }
}
