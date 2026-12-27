// Montée de la chance de rencontre, pas à pas : douze réglages de 4 octets dans le code, choisis par le « taux » (1 à 12)
// des tables de rencontres. Table retrouvée par sa forme : gain, pas entre deux gains, plafond, pas sans rencontre.
import type { UnysClimb } from '../../../shared/unysWild'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'

const ROWS = 12
const SIZE = 4
const between = (v: number, a: number, b: number): boolean => v >= a && v <= b

// Réglages identiques entre eux : les taux 3, 9 et 12 (les lieux ordinaires), et les taux 5 et 6.
const TWINS = [[2, 8], [2, 11], [4, 5]]

/** Débuts possibles : petits gains, plafonds d'au moins trois gains, et les réglages qui se répètent. */
export function findUnysClimbs(b: Buffer): number[] {
  const out: number[] = []
  next: for (let o = 0; o + ROWS * SIZE <= b.length; o += 4) {
    const seen = new Set<number>()
    for (let i = 0; i < ROWS; i++) {
      const at = o + i * SIZE
      const [add, every, max, wait] = [b[at], b[at + 1], b[at + 2], b[at + 3]]
      if (!between(add, 1, 9) || !between(every, 1, 30) || !between(max, 3 * add, 60) || !between(wait, 1, 12)) continue next
      seen.add(b.readUInt32LE(at))
    }
    const row = (i: number): number => b.readUInt32LE(o + i * SIZE)
    if (seen.size >= 5 && TWINS.every(([x, y]) => row(x) === row(y))) out.push(o)
  }
  return out
}

const cache = new WeakMap<NdsRom, UnysClimb[]>()

export function readUnysClimbs(rom: NdsRom): UnysClimb[] {
  let got = cache.get(rom)
  if (got) return got
  const { main, overlays } = readGen5Modules(rom)
  const hits = [main, ...overlays].flatMap((m) => findUnysClimbs(m.data).map((at) => ({ m, at })))
  if (hits.length !== 1) throw new Error(`montée des rencontres : ${hits.length} tables possibles au lieu d'une`)
  const { m, at } = hits[0]
  got = Array.from({ length: ROWS }, (_, i) => {
    const o = at + i * SIZE
    return { add: m.data[o], every: m.data[o + 1], max: m.data[o + 2], wait: m.data[o + 3] }
  })
  cache.set(rom, got)
  return got
}

/** Réglage d'un taux de table ; hors des douze : le premier, comme le jeu. */
export const unysClimb = (rom: NdsRom, rate: number): UnysClimb => readUnysClimbs(rom)[rate - 1] ?? readUnysClimbs(rom)[0]
