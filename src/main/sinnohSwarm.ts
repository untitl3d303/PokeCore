// Essaim du jour : une route dont la table de rencontres garde une espèce à part, qui remplace alors les deux premiers
// emplacements des herbes.
import { ARCHIVES, readZoneHeaders } from './nds/gen4/gen4Maps'
import { isHgss } from './nds/hgss/hgssRom'
import { johtoSwarmToday, johtoWithSwarm } from './johtoSwarm'
import type { NdsRom } from './nds/ndsRom'
import type { WildTables } from '@shared/wild'

export function swarmToday(rom: NdsRom, now = Date.now()): { zone: number; place: number; species: number } | null {
  if (isHgss(rom)) return johtoSwarmToday(rom, now)
  const wild = rom.narc(ARCHIVES.wild)
  const found = readZoneHeaders(rom).flatMap((z) => {
    const w = wild[z.wild]
    if (!w || !w.readUInt32LE(0)) return []
    const species = w.readUInt32LE(100)
    const usual = Array.from({ length: 12 }, (_, i) => w.readUInt32LE(8 + i * 8))
    return species && !usual.includes(species) ? [{ zone: z.id, place: z.place, species }] : []
  })
  return found.length ? found[Math.floor(now / 86400000) % found.length] : null
}

export function withSwarm(rom: NdsRom, zone: number, tables: WildTables | undefined): WildTables | undefined {
  if (isHgss(rom)) return johtoWithSwarm(rom, zone, tables)
  const s = swarmToday(rom)
  if (!tables?.land || !s || s.zone !== zone) return tables
  return { ...tables, land: { ...tables.land, slots: tables.land.slots.map((slot, i) => (i < 2 ? { ...slot, species: s.species } : slot)) } }
}
