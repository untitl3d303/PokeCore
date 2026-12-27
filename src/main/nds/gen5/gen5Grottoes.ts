// Trouées Cachées (5e génération) : ce que chacune peut contenir. Quatre groupes par emplacement, tirés au sort.
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'

const ARCHIVE = 'a/2/7/3'
const GROUPS = 4
const MONS = 3
const ITEMS = 4
const MON_SIZE = 26 // espèce (u16), puis niveau maximum, minimum, seuil femelle, forme : quatre groupes chacun, 2 octets inutiles
const SIZE = 2 * MONS * MON_SIZE + 2 * ITEMS * GROUPS * 2

export interface Gen5GrottoMon {
  species: number
  min: number
  max: number // le niveau tiré reste sous ce maximum, sauf s'il vaut le minimum
  femaleBelow: number
  form: number
}

export interface Gen5Grotto {
  mons: Gen5GrottoMon[][] // [emplacement 0 à 2][groupe 0 à 3]
  items: number[][] // objets visibles, [emplacement 3 à 6][groupe]
  hidden: number[][] // objets cachés, [emplacement 7 à 10][groupe]
}

/** La version blanche occupe la première moitié des monstres, la noire la seconde. */
export function parseGen5Grotto(b: Buffer): Gen5Grotto {
  if (b.length !== SIZE) throw new Error(`Trouée Cachée illisible : ${b.length} octets`)
  const groups = <T>(f: (g: number) => T): T[] => Array.from({ length: GROUPS }, (_, g) => f(g))
  const items = (at: number): number[][] => Array.from({ length: ITEMS }, (_, s) => groups((g) => b.readUInt16LE(at + (s * GROUPS + g) * 2)))
  const first = 2 * MONS * MON_SIZE
  return {
    mons: Array.from({ length: MONS }, (_, s) => {
      const o = s * MON_SIZE
      return groups((g) => ({ species: b.readUInt16LE(o + g * 2), max: b[o + 8 + g], min: b[o + 12 + g], femaleBelow: b[o + 16 + g], form: b[o + 20 + g] }))
    }),
    items: items(first),
    hidden: items(first + ITEMS * GROUPS * 2)
  }
}

export const readGen5Grottoes = (rom: NdsRom): Gen5Grotto[] => rom.narc(ARCHIVE).map(parseGen5Grotto)

const SLOTS = 10 // emplacements dont la chance est écrite ; le reste des cent revient au suivant (un objet caché)
const known = new WeakMap<NdsRom, number[][]>()

/** Suite d'autant de rangées de dix chances sur cent que de Trouées, toutes pareilles. */
export function chancesIn(b: Buffer, count: number): number[][] {
  const found: number[][] = []
  for (let o = 0; o + count * SLOTS <= b.length; o++) {
    const row = b.subarray(o, o + SLOTS)
    const sum = row.reduce((s, n) => s + n, 0)
    if (sum < 50 || sum > 100 || row.some((n) => !n || n > 50)) continue
    let i = 1
    while (i < count && b.subarray(o + i * SLOTS, o + (i + 1) * SLOTS).equals(row)) i++
    if (i === count) found.push([...row])
  }
  return found
}

/** Chances sur cent des onze emplacements (0 à 2 monstre, 3 à 6 objet, 7 à 10 objet caché), par Trouée. */
export function gen5GrottoChances(rom: NdsRom): number[][] {
  let got = known.get(rom)
  if (got) return got
  const count = rom.narc(ARCHIVE).length
  const hits: number[][] = []
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...chancesIn(readOverlay(rom, i), count))
  if (hits.length !== 1) throw new Error(`chances des Trouées : ${hits.length} tables au lieu d'une`)
  const row = [...hits[0], 100 - hits[0].reduce((s, n) => s + n, 0)]
  got = Array.from({ length: count }, () => row)
  known.set(rom, got)
  return got
}
