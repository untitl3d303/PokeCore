// Sinnoh : maîtres de capacités payés en tessons. La liste et les prix sont retrouvés dans le code de la ROM par leur forme.
import type { NdsRom } from './nds/ndsRom'

export interface TutorMove {
  move: number
  cost: [number, number, number, number] // tessons rouges, bleus, jaunes, verts
  place: number // quel maître
}

const SIZE = 12
const CACHE = new WeakMap<NdsRom, TutorMove[]>()

/** La table : au moins 30 lignes de suite « attaque, quatre petits prix, lieu 0 à 2 ». */
export function readTutorMoves(rom: NdsRom): TutorMove[] {
  let list = CACHE.get(rom)
  if (list) return list
  const b = rom.read(0, 0x400000) // le code du jeu est au début de la ROM
  const ok = (o: number): boolean => {
    if (o + SIZE > b.length) return false
    const move = b.readUInt16LE(o)
    const cost = b.subarray(o + 2, o + 6)
    const total = cost.reduce((n, x) => n + x, 0)
    return move > 0 && move <= 467 && total >= 2 && total <= 12 && cost.every((x) => x <= 8) && b.readUInt16LE(o + 6) === 0 && b.readUInt32LE(o + 8) <= 2
  }
  list = []
  for (let o = 0; o + SIZE * 30 < b.length && !list.length; o += 4) {
    if (!ok(o)) continue
    let n = 1
    while (ok(o + n * SIZE)) n++
    if (n < 30) continue
    list = Array.from({ length: n }, (_, i) => {
      const at = o + i * SIZE
      return { move: b.readUInt16LE(at), cost: [b[at + 2], b[at + 3], b[at + 4], b[at + 5]], place: b.readUInt32LE(at + 8) }
    })
  }
  CACHE.set(rom, list)
  return list
}
