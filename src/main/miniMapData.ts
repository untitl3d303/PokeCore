// Minimap : routes de la région jouée (gardées en mémoire) et place des joueurs dessus. Aucune image envoyée.
import { mapPixel } from '@shared/sinnohTownMap'
import { JOHTO_MAP_STEP } from '@shared/johtoTownMap'
import { sinnohZone } from '@shared/sinnoh'
import { snapToRoads, type MiniMapPlace, type MiniMapRoads, type MiniMapSpot } from '@shared/miniMap'
import { KANTO_COLUMN, johtoBlock, johtoCells, johtoKantoShown, type JohtoCell } from './johtoTownMap'
import { gbaRoads, johtoRoads, sinnohRoads } from './miniMapBuild'
import type { NdsRom } from './nds/ndsRom'
import { readZoneHeaders, type ZoneHeader } from './nds/gen4/gen4Maps'
import { townMapGrid } from './nds/gen4/gen4TownMap'
import { getActiveRegion } from './romStore'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'
import type { TownMapWho } from './sinnohTownMapData'
import { regionData, spotOnRegion } from './townMapData'

const cache = new Map<string, MiniMapRoads>()

// La Minimap relit la place des joueurs sans arrêt : la liste des lieux (longue à lire) n'est lue qu'une fois par ROM.
interface DsPlaces {
  id: number
  zones: ZoneHeader[]
  all: JohtoCell[] // Johto et Kanto (HeartGold)
  west: JohtoCell[] // sans Kanto
}
const dsPlaces = new WeakMap<NdsRom, DsPlaces>()
let nextRom = 0

function placesOf(rom: NdsRom, johto: boolean): DsPlaces {
  let p = dsPlaces.get(rom)
  if (!p) {
    const all = johto ? johtoCells(rom, true) : []
    p = { id: ++nextRom, zones: readZoneHeaders(rom), all, west: all.filter((c) => c[0] < KANTO_COLUMN) }
    dsPlaces.set(rom, p)
  }
  return p
}

function roadsFor(key: string, make: () => MiniMapRoads): MiniMapRoads {
  let r = cache.get(key)
  if (!r) cache.set(key, (r = make()))
  return r
}

type Raw = { id: string; x: number; y: number }

function placed(key: string, roads: MiniMapRoads, raw: Raw[]): MiniMapPlace {
  const spots: MiniMapSpot[] = raw.map((p) => ({ id: p.id, ...snapToRoads(p, roads.roads, roads.step) }))
  return { key, spots }
}

/** `who[0]` = le joueur local : sa page (Îles Sevii) est celle qu'on montre. */
export async function miniMapPlace(who: TownMapWho[]): Promise<MiniMapPlace | null> {
  try {
    if (isSinnoh()) return await dsPlace(who)
    const found = await regionData()
    if (!found) return null
    const at = who.map((p) => ({ id: p.id, spot: spotOnRegion(found.data, p) }))
    const page = at.find((p) => p.id === 'me')?.spot?.page ?? 0
    const region = getActiveRegion()
    const key = `${found.sha1}:${region}:${page}`
    const roads = roadsFor(key, () => gbaRoads(found.data.info, page, region === 'hoenn'))
    return placed(key, roads, at.flatMap((p) => (p.spot && p.spot.page === page ? [{ id: p.id, x: p.spot.x, y: p.spot.y }] : [])))
  } catch (e) {
    console.error('Minimap illisible :', e)
    return null
  }
}

// Platine et HeartGold : mêmes places que leur écran Carte.
async function dsPlace(who: TownMapWho[]): Promise<MiniMapPlace | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const johto = isJohto()
  const { id, zones, all, west } = placesOf(rom, johto)
  const kanto = johto && (await johtoKantoShown(zones, all, who))
  const key = `ds${id}:${johto ? (kanto ? 'johto-kanto' : 'johto') : 'sinnoh'}`
  const roads = roadsFor(key, () => (johto ? johtoRoads(rom, kanto) : sinnohRoads(rom)))
  const cells = johto ? (kanto ? all : west) : null
  const raw = who.flatMap((p): Raw[] => {
    const zone = sinnohZone(p.group, p.index)
    if (cells) {
      const b = johtoBlock(rom, zones, cells, zone, p.x, p.y)
      return b ? [{ id: p.id, x: (b[0] + 0.5) * JOHTO_MAP_STEP, y: (b[1] + 0.5) * JOHTO_MAP_STEP }] : []
    }
    const b = zones[zone] ? townMapGrid(rom).blockOf(zone, p.x, p.y) : null
    return b ? [{ id: p.id, ...mapPixel(b[0], b[1]) }] : []
  })
  return placed(key, roads, raw)
}

/** Routes d'une clé rendue par miniMapPlace. */
export const miniMapRoads = (key: string): MiniMapRoads | null => cache.get(key) ?? null
