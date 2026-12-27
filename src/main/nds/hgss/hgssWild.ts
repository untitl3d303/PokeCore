// HeartGold : rencontres sauvages (196 octets par fichier), arbres à Coup d'Boule et monstres de départ.
// `rom` peut être la ROM brute ou la vue asGen4 (les chemins a/x/y/z restent présents).
import type { WildArea, WildSlot, WildTables } from '@shared/wild'
import type { NdsRom } from '../ndsRom'

export const HGSS_WILD = 'a/0/3/7' // HeartGold
const SS_WILD = 'a/1/3/6'
/** Les deux cartouches portent les deux archives ; chacune lit la sienne. */
export const hgssWildPath = (rom: { code: string }): string => (rom.code.startsWith('IPG') ? SS_WILD : HGSS_WILD)
export const HGSS_HEADBUTT = 'a/2/5/2' // un fichier par zone
export const HGSS_WILD_SIZE = 196
const EVOLUTIONS = 'a/0/3/4'

export type HgssDayPart = 'matin' | 'jour' | 'nuit'
const PARTS: HgssDayPart[] = ['matin', 'jour', 'nuit']

export interface HgssWild {
  tables: WildTables // cannes : 5 + 5 + 5 emplacements, comme Sinnoh
  radio: { hoenn: number[]; sinnoh: number[] } // espèces ajoutées par la radio
  swarm: { land: number; water: number; night: number; fish: number } // apparitions massives
}

/** Emplacements d'eau : niveau minimum, niveau maximum, espèce. */
const water = (b: Buffer, at: number, n: number): WildSlot[] =>
  Array.from({ length: n }, (_, i) => ({ min: b[at + i * 4], max: b[at + i * 4 + 1], species: b.readUInt16LE(at + i * 4 + 2) }))

export function parseHgssWild(b: Buffer, part: HgssDayPart): HgssWild {
  if (b.length !== HGSS_WILD_SIZE) throw new Error(`table de rencontres illisible : ${b.length} octets`)
  const [land, surf, rock, ...rods] = b.subarray(0, 6)
  const u16 = (o: number): number => b.readUInt16LE(o)
  const tables: WildTables = {}
  if (land) {
    const at = 20 + PARTS.indexOf(part) * 24
    tables.land = { rate: land, slots: Array.from({ length: 12 }, (_, i) => ({ species: u16(at + i * 2), min: b[8 + i], max: b[8 + i] })) }
  }
  const area = (rate: number, at: number, n: number): WildArea | undefined => (rate ? { rate, slots: water(b, at, n) } : undefined)
  if (surf) tables.water = area(surf, 100, 5)
  if (rock) tables.rock = area(rock, 120, 2)
  const rate = rods.find((r) => r > 0)
  if (rate) tables.fish = { rate, rods, slots: rods.flatMap((r, i) => (r ? water(b, 128 + i * 20, 5) : Array.from({ length: 5 }, () => ({ species: 0, min: 0, max: 0 })))) }
  return {
    tables,
    radio: { hoenn: [u16(92), u16(94)], sinnoh: [u16(96), u16(98)] },
    swarm: { land: u16(188), water: u16(190), night: u16(192), fish: u16(194) }
  }
}

export interface HeadbuttSlot {
  species: number
  min: number
  max: number
}

export interface Headbutt {
  common: HeadbuttSlot[] // 6 emplacements des arbres ordinaires
  rare: HeadbuttSlot[] // 6 emplacements (second groupe)
  special: HeadbuttSlot[] // 6 emplacements des arbres secrets
  trees: { x: number; z: number }[][] // cases de chaque arbre ordinaire (repère de la matrice)
  secretTrees: { x: number; z: number }[][]
}

/** null : la zone n'a pas d'arbre à secouer. */
export function parseHeadbutt(b: Buffer): Headbutt | null {
  if (b.length < 4) throw new Error('table des arbres illisible')
  const normal = b.readUInt16LE(0)
  const secret = b.readUInt16LE(2)
  if (!normal && !secret) return null
  if (b.length !== 76 + (normal + secret) * 24) throw new Error(`table des arbres illisible : ${b.length} octets`)
  const slots = (from: number): HeadbuttSlot[] =>
    Array.from({ length: 6 }, (_, i) => ({ species: b.readUInt16LE(from + i * 4), min: b[from + i * 4 + 2], max: b[from + i * 4 + 3] }))
  const trees = Array.from({ length: normal + secret }, (_, i) =>
    Array.from({ length: 6 }, (_, k) => ({ x: b.readUInt16LE(76 + i * 24 + k * 4), z: b.readUInt16LE(78 + i * 24 + k * 4) })).filter((p) => p.x !== 0xffff)
  )
  return { common: slots(4), rare: slots(28), special: slots(52), trees: trees.slice(0, normal), secretTrees: trees.slice(normal) }
}

export const hgssHeadbutt = (rom: NdsRom, zone: number): Headbutt | null => parseHeadbutt(rom.narc(HGSS_HEADBUTT)[zone])

/** Les trois premières lignées à trois stades de la 2e génération (même règle que pour Sinnoh). */
export function hgssStarters(rom: NdsRom): number[] {
  const evo = rom.narc(EVOLUTIONS)
  const next = (n: number): number[] => Array.from({ length: 7 }, (_, i) => evo[n]?.readUInt16LE(i * 6 + 4) ?? 0).filter(Boolean)
  const out: number[] = []
  for (let n = 152; n < 252 && out.length < 3; n++)
    if (next(n).includes(n + 1) && next(n + 1).includes(n + 2)) {
      out.push(n)
      n += 2
    }
  if (out.length !== 3) throw new Error('monstres de départ introuvables')
  return out
}
