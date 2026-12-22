// Sinnoh : rencontres sauvages (424 octets par fichier), fond de combat et monstres de départ, lus dans la ROM DS.
import { TERRAIN } from '@shared/battleBg'
import type { WildArea, WildSlot, WildTables } from '@shared/wild'
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, NO_WILD, readZoneHeaders, type ZoneHeader } from './gen4Maps'

export const WILD_SIZE = 424
const EVOLUTIONS = 'poketool/personal/evo.narc' // 7 fois (méthode, valeur, cible) sur 2 octets chacun

export type DayPart = 'matin' | 'jour' | 'nuit'
/** Matin de 4 h à 9 h, jour (et crépuscule) de 10 h à 19 h, nuit de 20 h à 3 h. */
export const dayPart = (hour: number): DayPart => (hour >= 4 && hour < 10 ? 'matin' : hour >= 10 && hour < 20 ? 'jour' : 'nuit')

// Positions : herbe (taux, 12 x niveau + espèce), envahisseurs, jour, nuit, ... puis surf, inutilisé, 3 cannes.
const DAY = 108
const NIGHT = 116
const SURF = 204
const RODS = [292, 336, 380]

/** Cinq emplacements d'eau : niveau maximum, niveau minimum, espèce. */
const water = (b: Buffer, at: number): WildSlot[] =>
  Array.from({ length: 5 }, (_, i) => {
    const o = at + 4 + i * 8
    return { species: b.readUInt32LE(o + 4), min: b[o + 1], max: b[o] }
  })

export function parseWild(b: Buffer, part: DayPart): WildTables {
  if (b.length !== WILD_SIZE) throw new Error(`table de rencontres illisible : ${b.length} octets`)
  const out: WildTables = {}
  const landRate = b.readUInt32LE(0)
  if (landRate) {
    const slots = Array.from({ length: 12 }, (_, i) => {
      const level = b.readInt8(4 + i * 8)
      return { species: b.readUInt32LE(8 + i * 8), min: level, max: level }
    })
    // Le jour et la nuit, les emplacements 2 et 3 changent d'espèce.
    const at = part === 'jour' ? DAY : part === 'nuit' ? NIGHT : null
    if (at !== null) [0, 1].forEach((i) => (slots[2 + i].species = b.readUInt32LE(at + i * 4)))
    out.land = { rate: landRate, slots }
  }
  const surfRate = b.readUInt32LE(SURF)
  if (surfRate) out.water = { rate: surfRate, slots: water(b, SURF) }
  // Pêche : les trois cannes à la suite (voir SINNOH_ROD_FIRST_SLOT).
  const rates = RODS.map((at) => b.readUInt32LE(at))
  const rate = rates.find((r) => r > 0)
  if (rate) out.fish = { rate, slots: RODS.flatMap((at, i): WildSlot[] => (rates[i] ? water(b, at) : Array.from({ length: 5 }, () => ({ species: 0, min: 0, max: 0 })))) }
  return out
}

const headers = new WeakMap<NdsRom, ZoneHeader[]>()
function headerOf(rom: NdsRom, zone: number): ZoneHeader | undefined {
  let h = headers.get(rom)
  if (!h) headers.set(rom, (h = readZoneHeaders(rom)))
  return h[zone]
}

/** Tables de la zone à cette heure ; undefined : pas de rencontres ici. */
export function sinnohWild(rom: NdsRom, zone: number, hour: number): WildTables | undefined {
  const file = headerOf(rom, zone)?.wild
  if (file === undefined || file === NO_WILD) return undefined
  return parseWild(rom.narc(ARCHIVES.wild)[file], dayPart(hour))
}

// Le jeu de la DS laisse passer 40 % des pas puis teste le taux ; la scène de carte teste le taux seul.
const scaled = (a: WildArea | undefined): number | undefined => (a ? Math.max(1, Math.round(a.rate * 0.4)) : undefined)

/** Taux à donner à la scène de carte (comme ceux d'une carte GBA). */
export function sinnohWildRates(rom: NdsRom, zone: number): { land?: number; water?: number } | undefined {
  const t = sinnohWild(rom, zone, 12)
  return t?.land || t?.water ? { land: scaled(t.land), water: scaled(t.water) } : undefined
}

export const MAP_KIND = { cave: 3, indoors: 4 } as const
/** Centre de soin : reconnu au nom interne de la zone (le type de carte est « intérieur » comme une maison). */
export const isSinnohCenter = (rom: NdsRom, zone: number): boolean => /PC\d+$/.test(headerOf(rom, zone)?.name ?? '')
export const mapKindOf = (rom: NdsRom, zone: number): number => (headerOf(rom, zone)?.flags ?? 0) & 0x7f

// Fond de combat de la zone : plaine, eau, ville, forêt, montagne, neige, 3 intérieurs, 3 grottes, puis la Ligue.
const BACKGROUNDS = [
  TERRAIN.plain, TERRAIN.water, TERRAIN.plain, TERRAIN.grass, TERRAIN.mountain, TERRAIN.mountain,
  TERRAIN.building, TERRAIN.building, TERRAIN.building, TERRAIN.cave, TERRAIN.cave, TERRAIN.cave
]

/** Fond de combat : la case où l'on est d'abord (herbe, eau, sable), sinon le fond prévu par la zone. */
export function sinnohTerrain(rom: NdsRom, zone: number, grass: boolean, onWater: boolean, beh?: number): number {
  const flags = headerOf(rom, zone)?.flags ?? 0
  const base = BACKGROUNDS[(flags >> 7) & 31] ?? TERRAIN.building
  if (grass) return TERRAIN.grass
  if (beh === 0x21) return TERRAIN.sand
  if (onWater) return base === TERRAIN.cave ? TERRAIN.pond : TERRAIN.water
  return base
}

/** Les trois monstres de départ : les trois premières lignées à trois stades après la 3e génération. */
export function sinnohStarters(rom: NdsRom): number[] {
  const evo = rom.narc(EVOLUTIONS)
  const next = (n: number): number[] => Array.from({ length: 7 }, (_, i) => evo[n]?.readUInt16LE(i * 6 + 4) ?? 0).filter(Boolean)
  const out: number[] = []
  for (let n = 387; n < evo.length && out.length < 3; n++)
    if (next(n).includes(n + 1) && next(n + 1).includes(n + 2)) {
      out.push(n)
      n += 2
    }
  if (out.length !== 3) throw new Error('monstres de départ introuvables')
  return out
}
