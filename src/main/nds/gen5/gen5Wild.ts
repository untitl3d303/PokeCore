// Rencontres sauvages d'Unys : 232 octets par table, ou quatre tables à la suite (printemps, été, automne, hiver).
// Octets 0 à 6 : taux des sept sortes de rencontre, octet 7 : drapeaux ; puis les emplacements de 4 octets
// (espèce et forme sur 16 bits, niveau minimum, niveau maximum).
import type { WildArea, WildSlot, WildTables } from '@shared/wild'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { NO_WILD } from '../gen4/gen4Maps'
import { readGen5Zones, type Gen5Zone } from './gen5Zones'

const ARCHIVE = 'a/1/2/7'
export const GEN5_WILD_SIZE = 232
/** Forme « au hasard » d'un emplacement. */
export const GEN5_RANDOM_FORM = 31

export interface Gen5WildSlot extends WildSlot {
  form?: number
}

export interface Gen5WildArea extends WildArea {
  slots: Gen5WildSlot[]
}

export interface Gen5WildTables extends WildTables {
  land?: Gen5WildArea // herbe
  dark?: Gen5WildArea // herbe sombre
  shaking?: Gen5WildArea // herbe qui bouge (poussière, ombre)
  water?: Gen5WildArea // surf
  ripple?: Gen5WildArea // surf dans l'eau qui bouge
  fish?: Gen5WildArea // pêche
  fishRipple?: Gen5WildArea // pêche dans l'eau qui bouge
  flags: number
}

// Ordre des sept sortes dans le fichier : clé, nombre d'emplacements.
const GROUPS = [
  ['land', 12],
  ['dark', 12],
  ['shaking', 12],
  ['water', 5],
  ['ripple', 5],
  ['fish', 5],
  ['fishRipple', 5]
] as const

/** Chances des emplacements (ligne normale) : herbes, eaux, pêches. */
export interface Gen5WildWeights {
  land: number[]
  water: number[]
  fish: number[]
}

function parseTables(b: Buffer, weights?: Gen5WildWeights): Gen5WildTables {
  const out: Gen5WildTables = { flags: b[7] }
  let at = 8
  GROUPS.forEach(([key, count], g) => {
    const rate = b[g]
    if (rate) {
      const slots = Array.from({ length: count }, (_, i): Gen5WildSlot => {
        const o = at + i * 4
        const raw = b.readUInt16LE(o)
        const form = raw >> 11
        return { species: raw & 0x7ff, min: b[o + 2], max: b[o + 3], ...(form ? { form } : {}) }
      })
      const w = weights && (g < 3 ? weights.land : g < 5 ? weights.water : weights.fish)
      out[key] = { rate, slots, ...(w ? { weights: w } : {}) }
    }
    at += count * 4
  })
  return out
}

export function parseGen5Wild(b: Buffer, weights?: Gen5WildWeights): { seasons: Gen5WildTables[] } {
  if (b.length !== GEN5_WILD_SIZE && b.length !== 4 * GEN5_WILD_SIZE) throw new Error(`table de rencontres illisible : ${b.length} octets`)
  return { seasons: Array.from({ length: b.length / GEN5_WILD_SIZE }, (_, i) => parseTables(b.subarray(i * GEN5_WILD_SIZE, (i + 1) * GEN5_WILD_SIZE), weights)) }
}

// Dans le code, les trois tables se suivent : 4 lignes de 5 (surf), 4 lignes de 5 (pêche), 4 lignes de 12 (herbes).
// Chaque ligne fait 100 et la première (la normale) ne remonte jamais ; les autres servent aux pouvoirs spéciaux.
const BLOCKS = [5, 5, 12]
const BLOCK_SIZE = 4 * BLOCKS.reduce((a, n) => a + n, 0)

export function findGen5WildWeights(b: Buffer): Gen5WildWeights[] {
  const found: Gen5WildWeights[] = []
  next: for (let o = 0; o + BLOCK_SIZE <= b.length; o++) {
    const first: number[][] = []
    let at = o
    for (const n of BLOCKS) {
      for (let r = 0; r < 4; r++, at += n) {
        let sum = 0
        for (let i = 0; i < n; i++) {
          if (!b[at + i] || (!r && i && b[at + i] > b[at + i - 1])) continue next
          sum += b[at + i]
        }
        if (sum !== 100) continue next
        if (!r) first.push([...b.subarray(at, at + n)])
      }
    }
    found.push({ water: first[0], fish: first[1], land: first[2] })
  }
  return found
}

const weightsCache = new WeakMap<NdsRom, Gen5WildWeights>()

export function readGen5WildWeights(rom: NdsRom): Gen5WildWeights {
  let got = weightsCache.get(rom)
  if (got) return got
  const hits = findGen5WildWeights(readArm9(rom))
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findGen5WildWeights(readOverlay(rom, i)))
  if (hits.length !== 1) throw new Error(`chances des rencontres : ${hits.length} tables possibles au lieu d'une`)
  weightsCache.set(rom, (got = hits[0]))
  return got
}

const zonesCache = new WeakMap<NdsRom, Gen5Zone[]>()

/** Tables de la zone pour la saison (0 printemps à 3 hiver) ; undefined : pas de rencontres ici. */
export function gen5Wild(rom: NdsRom, zone: number, season: number): Gen5WildTables | undefined {
  let zones = zonesCache.get(rom)
  if (!zones) zonesCache.set(rom, (zones = readGen5Zones(rom)))
  const file = zones[zone]?.wild
  if (file === undefined || file === NO_WILD) return undefined
  const { seasons } = parseGen5Wild(rom.narc(ARCHIVE)[file], readGen5WildWeights(rom))
  return seasons[seasons.length === 1 ? 0 : season]
}
