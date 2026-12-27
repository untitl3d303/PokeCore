// Les tables de la croisière (L'Étoile d'Unys), retrouvées par leur forme dans les surcouches : deux listes de dix
// Dresseurs {image, dresseur, phrase, phrase suivante} aux mêmes images et phrases, cinq couples, quinze passagers, le
// côté et la couleur de porte des quinze cabines, et le nombre de Dresseurs à bord selon le jour (lundi d'abord).
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'

export interface BoatGuest { model: number; values: [number, number]; trainer: number }
export interface BoatTables {
  trainers: [BoatGuest[], BoatGuest[]] // après la Ligue, avant
  pairs: BoatGuest[]
  people: BoatGuest[]
  sides: { port: number; blue: number }[]
  counts: number[]
}

export const ROOMS = 15
const u32 = (b: Buffer, o: number): number => b.readUInt32LE(o)

/** `n` fiches {image, [dresseur], v, w} à partir de o, v croissant et w = v + `step` ; null sinon. */
function rows(b: Buffer, o: number, n: number, size: 12 | 16, step: number): BoatGuest[] | null {
  if (o < 0 || o + n * size > b.length) return null
  const out: BoatGuest[] = []
  for (let i = 0; i < n; i++) {
    const at = o + i * size
    const trainer = size === 16 ? u32(b, at + 4) : 0
    const [model, v, w] = [u32(b, at), u32(b, at + size - 8), u32(b, at + size - 4)]
    if (!model || model > 999 || (size === 16 && (!trainer || trainer > 999)) || w !== v + step || v > 999 || (i && v <= out[i - 1].values[0])) return null
    out.push({ model, trainer, values: [v, w] })
  }
  return out
}

export function findBoat(b: Buffer): BoatTables[] {
  const found: BoatTables[] = []
  const lists = (size: 12 | 16, n: number, step: number): BoatGuest[][] => {
    const out: BoatGuest[][] = []
    for (let o = 0; o + n * size <= b.length; o += 4) {
      const got = rows(b, o, n, size, step)
      if (got) out.push(got)
    }
    return out
  }
  for (let o = 120; o + 320 <= b.length; o += 4) {
    const after = rows(b, o, 10, 16, 1)
    const before = after && rows(b, o + 160, 10, 16, 1)
    if (!after || !before || !after.every((g, i) => g.model === before[i].model && g.values[0] === before[i].values[0] && g.trainer !== before[i].trainer)) continue
    const raw = Array.from({ length: ROOMS * 2 }, (_, i) => u32(b, o - 120 + i * 4))
    const sides = Array.from({ length: ROOMS }, (_, i) => ({ port: raw[i * 2], blue: raw[i * 2 + 1] }))
    if (raw.some((v) => v > 1) || !sides.some((s) => s.port) || !sides.some((s) => s.blue)) continue
    const list = (keep: (s: (typeof sides)[number]) => boolean): Buffer => Buffer.from(sides.flatMap((s, i) => (keep(s) ? [i] : [])))
    // cabines bleues, puis celles d'un bord, les sept nombres, celles de l'autre bord
    const head = Buffer.concat([list((s) => !!s.blue), list((s) => !!s.port)])
    const at = b.indexOf(head)
    const tail = list((s) => !s.port)
    const counts = [...b.subarray(at + head.length, at + head.length + 7)]
    if (at < 0 || !b.subarray(at + head.length + 7, at + head.length + 7 + tail.length).equals(tail) || counts.some((c) => !c || c > ROOMS - 2)) continue
    for (const pairs of lists(12, 5, 1))
      for (const people of lists(12, ROOMS, 0)) found.push({ trainers: [after, before], pairs, people, sides, counts })
  }
  return found
}

const cache = new WeakMap<NdsRom, BoatTables>()

export function readBoat(rom: NdsRom): BoatTables {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap((m) => findBoat(m.data))
  if (found.length !== 1) throw new Error(`croisière : ${found.length} jeux de tables au lieu d'un`)
  cache.set(rom, (got = found[0]))
  return got
}
