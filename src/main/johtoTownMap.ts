// Données de l'écran de carte à Johto : image et liste des lieux de la ROM, villes visitées, place des joueurs.
// Kanto reste hors de l'image tant qu'aucun joueur n'y est allé ; les routes 26 à 28 et le Plateau Indigo, à
// l'ouest de la coupure, sont toujours montrés.
import { seenZones } from '@shared/coop/seenZones'
import { sinnohZone } from '@shared/sinnoh'
import type { SinnohTownData, SinnohTownSpot } from '@shared/sinnohTownMap'
import { JOHTO_MAP_STEP } from '@shared/johtoTownMap'
import type { NdsRom } from './nds/ndsRom'
import { readZoneHeaders, type ZoneHeader } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { townMapGrid } from './nds/gen4/gen4TownMap'
import { outsideBlock } from './nds/gen4/gen4TownMapInfo'
import { cut, pngUrl } from './nds/gen4/gen4UiGfx'
import { HGSS_MAP_ROW, hgssMapSpots } from './nds/hgss/hgssFly'
import { hgssMapMarks, hgssRegionMap } from './nds/hgss/hgssRegionMap'
import { sinnohFly, sinnohPlaces } from './sinnohData'
import { johtoRoamZones } from './johtoRoam'
import { loadSave } from './saveStore'
import type { TownMapWho } from './sinnohTownMapData'

/** Première colonne qui n'appartient qu'à Kanto. */
export const KANTO_COLUMN = 29
const EVENT_ONLY = /^D51/ // lieu d'un évènement spécial, absent de la carte ordinaire

export type JohtoCell = [x: number, z: number, place: number]

/** Une case par bloc nommé : le premier lieu de la liste l'emporte, comme dans le jeu. */
export function johtoCells(rom: NdsRom, kanto: boolean): JohtoCell[] {
  const zones = readZoneHeaders(rom)
  const out = new Map<string, JohtoCell>()
  for (const s of hgssMapSpots(rom)) {
    if (EVENT_ONLY.test(zones[s.zone].name)) continue
    for (let z = s.y - HGSS_MAP_ROW; z < s.y - HGSS_MAP_ROW + s.h; z++)
      for (let x = s.x; x < s.x + s.w; x++)
        if (z >= 0 && (kanto || x < KANTO_COLUMN) && !out.has(`${x},${z}`)) out.set(`${x},${z}`, [x, z, zones[s.zone].place])
  }
  return [...out.values()]
}

/** Bloc de la carte où se trouve une case d'une zone ; intérieurs et grottes : celui de leur lieu. */
export function johtoBlock(rom: NdsRom, zones: ZoneHeader[], cells: JohtoCell[], zone: number, x: number, y: number): [number, number] | null {
  if (!zones[zone]) return null
  if (zones[zone].matrix === 0) {
    const at = townMapGrid(rom).blockOf(zone, x, y)
    if (at) return at
  }
  const cell = cells.find((c) => c[2] === zones[zone].place)
  if (zones[zone].matrix !== 0) {
    // dedans : la porte par où l'on est entré, si la carte montre ce bloc
    const out = outsideBlock(rom, zone)
    if (out && cells.some((c) => c[0] === out[0] && c[1] === out[1])) return out
  }
  return cell ? [cell[0], cell[1]] : null
}

/** Kanto se montre dès qu'un lieu qui n'est qu'à lui a été visité, ou qu'un joueur y est. `all` : toutes les cases, Kanto compris. */
export async function johtoKantoShown(zones: ZoneHeader[], all: JohtoCell[], who: TownMapWho[]): Promise<boolean> {
  const seen = seenZones(await loadSave(), (await sinnohPlaces()).zones)
  const west = new Set(all.filter((c) => c[0] < KANTO_COLUMN).map((c) => c[2]))
  const east = new Set(all.filter((c) => c[0] >= KANTO_COLUMN && !west.has(c[2])).map((c) => c[2]))
  const places = [...seen, ...who.map((p) => zones[sinnohZone(p.group, p.index)]?.place)]
  return places.some((p) => p !== undefined && east.has(p))
}

export async function johtoTownMap(rom: NdsRom, who: TownMapWho[]): Promise<SinnohTownData> {
  const zones = readZoneHeaders(rom)
  const all = johtoCells(rom, true)
  const kanto = await johtoKantoShown(zones, all, who)
  const full = hgssRegionMap(rom)
  const image = kanto ? full : cut(full, 0, 0, KANTO_COLUMN * JOHTO_MAP_STEP, full.height)
  const cells = kanto ? all : all.filter((c) => c[0] < KANTO_COLUMN)
  const names = readGen4Names(rom).places
  const spots: SinnohTownSpot[] = []
  for (const p of who) {
    const at = johtoBlock(rom, zones, cells, sinnohZone(p.group, p.index), p.x, p.y)
    if (at) spots.push({ id: p.id, x: at[0], z: at[1] })
  }
  const fly = (await sinnohFly()).map((t) => {
    const place = zones[sinnohZone(t.group, t.index)].place
    return { ...t, cells: cells.filter((c) => c[2] === place).map((c): [number, number] => [c[0], c[1]]) }
  })
  const roamers = (await johtoRoamZones()).flatMap((r) => {
    const own = cells.filter((c) => c[2] === zones[r.zone]?.place)
    const mid = own[own.length >> 1]
    return mid ? [{ x: mid[0], z: mid[1], species: r.species }] : [] // Kanto pas encore montré : rien
  })
  const marks = hgssMapMarks(rom, (await loadSave()).intro?.gender === 1)
  return {
    image: pngUrl(image),
    cursor: pngUrl(marks.cursor),
    player: pngUrl(marks.player),
    marks: { cursor: marks.cursor.width, player: marks.player.width },
    geo: { w: image.width, h: image.height },
    cells,
    names: Object.fromEntries(cells.map((c) => [c[2], names[c[2]]])),
    fly,
    spots,
    roamers
  }
}
