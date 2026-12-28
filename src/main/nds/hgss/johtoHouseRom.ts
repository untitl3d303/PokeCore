// Maison des Dresseurs : l'équipe par défaut est écrite dans le code du jeu, pas dans une archive. On la trouve par
// sa forme : trois fiches à pas régulier, numéro de dresseur d'origine 0x11111111 et niveau 50 vingt-deux octets après.
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readMainCode } from './hgssRom'

export interface HouseMon {
  species: number
  item: number
  moves: number[]
  pid: number
  ivs: number[] // ordre de la ROM : PV, attaque, défense, vitesse, attaque spé., défense spé.
  evs: number[]
  ability: number
  friendship: number
  level: number
}

const OWNER = 0x11111111
const LEVEL_AT = 22
const HOUSE_OVERLAY = 25 // essayé d'abord ; les autres modules ensuite

function mon(b: Buffer, at: number): HouseMon | null {
  const species = b.readUInt16LE(at - 12) & 0x7ff
  const moves = [0, 1, 2, 3].map((k) => b.readUInt16LE(at - 8 + k * 2))
  if (species < 1 || species > 493 || moves.some((m) => m > 467) || !moves[0]) return null
  const word = b.readUInt32LE(at + 8)
  return {
    species,
    item: b.readUInt16LE(at - 10),
    moves: moves.filter(Boolean),
    pid: b.readUInt32LE(at + 4),
    ivs: Array.from({ length: 6 }, (_, k) => (word >>> (k * 5)) & 31),
    evs: Array.from({ length: 6 }, (_, k) => b[at + 12 + k]),
    ability: b[at + 20],
    friendship: b[at + 21],
    level: b[at + LEVEL_AT]
  }
}

export function parseHouseTeam(b: Buffer): HouseMon[] | null {
  const hits: number[] = []
  for (let at = 12; at + LEVEL_AT < b.length; at += 4) if (b.readUInt32LE(at) === OWNER && b[at + LEVEL_AT] === 50) hits.push(at)
  for (let i = 0; i + 2 < hits.length; i++) {
    const step = hits[i + 1] - hits[i]
    if (step < 48 || step > 72 || hits[i + 2] - hits[i + 1] !== step) continue
    const team = [hits[i], hits[i + 1], hits[i + 2]].map((at) => mon(b, at))
    if (team.every((m) => m)) return team as HouseMon[]
  }
  return null
}

const found = new WeakMap<NdsRom, HouseMon[] | null>()

export function findHouseTeam(rom: NdsRom): HouseMon[] | null {
  const had = found.get(rom)
  if (had !== undefined) return had
  const count = overlayCount(rom)
  const parts: (() => Buffer)[] = [
    () => readOverlay(rom, HOUSE_OVERLAY),
    () => readMainCode(rom),
    ...Array.from({ length: count }, (_, id) => () => readOverlay(rom, id))
  ]
  let team: HouseMon[] | null = null
  for (const part of parts) {
    try {
      team = parseHouseTeam(part())
    } catch {
      team = null // module illisible : on passe au suivant
    }
    if (team) break
  }
  found.set(rom, team)
  return team
}
