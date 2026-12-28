// Épidémie du jour à HeartGold : un lieu de la table du jeu, où une espèce prend la place des rencontres habituelles.
import type { SaveData } from '@shared/mon'
import { SINNOH_SWARM } from '@shared/sinnohRun/extras'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import type { WildArea, WildTables } from '@shared/wild'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { isHgss } from './nds/hgss/hgssRom'
import { findSwarmTable, type SwarmSpot } from './nds/hgss/johtoSwarmRom'
import type { NdsRom } from './nds/ndsRom'

/** Épidémies annoncées ? Les parties qui ont passé la scène du Prof. avant ce code sont reconnues à Carmin-sur-Mer
 *  visitée après la Ligue (supposé : nom interne T06, comme pour la radio). */
export function swarmOn(rom: NdsRom, save: Pick<SaveData, 'story' | 'visitedZones'>): boolean {
  if (save.story.flags.includes(SINNOH_SWARM)) return true
  if (!isHgss(rom) || !save.story.flags.includes(SINNOH_CLEAR)) return false
  return readZoneHeaders(rom).some((z) => z.name === 'T06' && !!save.visitedZones?.includes(z.place)) // la partie retient des lieux
}

export function johtoSwarmToday(rom: NdsRom, now = Date.now()): (SwarmSpot & { place: number }) | null {
  const table = findSwarmTable(rom)
  if (!table) return null
  const spot = table[Math.floor(now / 86400000) % table.length]
  return { ...spot, place: readZoneHeaders(rom)[spot.zone]?.place ?? 0 }
}

const put = (area: WildArea, species: number, at: number[]): WildArea => ({ ...area, slots: area.slots.map((s, i) => (at.includes(i) ? { ...s, species } : s)) })

// Emplacements remplacés : ceux du jeu (les trois cannes sont rangées à la suite, 5 + 5 + 5).
export function johtoWithSwarm(rom: NdsRom, zone: number, tables: WildTables | undefined, now = Date.now()): WildTables | undefined {
  const s = johtoSwarmToday(rom, now)
  if (!tables || !s || s.zone !== zone) return tables
  if (s.kind === 0) return tables.land ? { ...tables, land: put(tables.land, s.species, [0, 1]) } : tables
  if (s.kind === 1) return tables.water ? { ...tables, water: put(tables.water, s.species, [0]) } : tables
  return tables.fish ? { ...tables, fish: put(tables.fish, s.species, [2, 5, 7, 8, 10, 11, 12, 13, 14]) } : tables
}
