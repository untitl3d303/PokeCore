// En-têtes de zone de HeartGold : 24 octets comme Platine, mais champs rangés autrement.
// Table retrouvée par sa forme : une fiche valide par nom interne de zone, une seule candidate.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, NO_WILD, type ZoneHeader } from '../gen4/gen4Maps'

const HEADER = 24
const NO_WILD_BYTE = 0xff
const RUN = 0x2000
// Météo -> numéro de Platine : pluie, averse, orage, neige (4 et 5), blizzard, sable, brouillard (9, 10), grotte noire.
// Aucune zone : 2 à 4, 6, 7, 9, 10, 12. Non traduits : 8 (posé à l'arrivée, hgssWeather), 13 (pénombre, Arcade de Combat).
const WEATHER: Record<number, number> = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 5, 6: 7, 7: 10, 9: 14, 10: 14, 11: 16, 12: 16 }

/** Table des en-têtes, retrouvée dans le code : une fiche valide par nom interne de zone. */
function zoneTable(rom: NdsRom): { names: Buffer; n: number; code: Buffer; at: number } {
  const names = rom.file('fielddata/maptable/mapname.bin')
  const n = names.length / 16
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))

  const count = (k: keyof typeof ARCHIVES): number => rom.narc(ARCHIVES[k]).length
  const max = { area: count('area'), matrix: count('matrix'), scripts: count('scripts'), texts: count('text'), events: count('events'), wild: count('wild') }
  const u16 = (o: number): number => code.readUInt16LE(o)
  const valid = (o: number): boolean =>
    (code[o] === NO_WILD_BYTE || code[o] < max.wild) &&
    code[o + 1] < max.area &&
    u16(o + 4) < max.matrix &&
    u16(o + 6) < max.scripts &&
    u16(o + 8) < max.scripts &&
    u16(o + 10) < max.texts &&
    u16(o + 16) < max.events
  const hits: number[] = []
  for (let at = 0; at + n * HEADER <= code.length; at += 4) {
    let i = 0
    while (i < n && valid(at + i * HEADER)) i++
    if (i === n) hits.push(at)
  }
  if (hits.length !== 1) throw new Error(`table des zones : ${hits.length} candidates au lieu d'une`)
  return { names, n, code, at: hits[0] }
}

/** Numéros de météo de HeartGold (avant conversion), un par zone. */
export function hgssZoneWeather(rom: NdsRom): number[] {
  const { n, code, at } = zoneTable(rom)
  return Array.from({ length: n }, (_, id) => code[at + id * HEADER + 20] >> 1) // bit 0 = Kanto
}

/** Zones de Kanto (bit 0 de l'octet de météo). */
export function hgssKantoZones(rom: NdsRom): boolean[] {
  const { n, code, at } = zoneTable(rom)
  return Array.from({ length: n }, (_, id) => (code[at + id * HEADER + 20] & 1) === 1)
}

/** `rom` = la vue rendue par asGen4 (chemins de Platine, code décompressé). */
export function readHgssZones(rom: NdsRom): ZoneHeader[] {
  const { names, n, code, at } = zoneTable(rom)
  const u16 = (o: number): number => code.readUInt16LE(o)
  return Array.from({ length: n }, (_, id) => {
    const o = at + id * HEADER
    return {
      id,
      name: names.toString('latin1', id * 16, id * 16 + 16).replace(/\0.*$/s, ''),
      wild: code[o] === NO_WILD_BYTE ? NO_WILD : code[o],
      area: code[o + 1],
      matrix: u16(o + 4),
      scripts: u16(o + 6),
      initScripts: u16(o + 8),
      texts: u16(o + 10),
      dayMusic: u16(o + 12),
      nightMusic: u16(o + 14),
      events: u16(o + 16),
      place: code[o + 18],
      weather: WEATHER[code[o + 20] >> 1] ?? 0, // bit 0 = Kanto
      camera: (code[o + 21] >> 4) | ((u16(o + 22) & 3) << 4),
      follow: (u16(o + 22) >> 2) & 3, // créature qui suit : 0 jamais, 1 petites seulement, 2 toutes
      radio: (u16(o + 22) & 0x8000) !== 0, // la radio se capte ici
      calls: { out: (u16(o + 22) & 0x2000) !== 0, in: (u16(o + 22) & 0x4000) !== 0, mom: code[o + 19] >> 4 },
      // rangé comme sur Platine : type de carte (bits 0-6), fond de combat (bits 7-11)
      // vélo, course, corde et vol (bits 12-15) ; la course est permise partout : le jeu n'utilise plus ce réglage
      flags: (code[o + 21] & 15) | (((u16(o + 22) >> 4) & 0x1ff) << 7) | RUN
    }
  })
}

/** Décor du panneau d'entrée de chaque zone (0 : pas de panneau). */
export function hgssAreaIcons(rom: NdsRom): number[] {
  const { n, code, at } = zoneTable(rom)
  return Array.from({ length: n }, (_, id) => code[at + id * HEADER + 19] & 15)
}
