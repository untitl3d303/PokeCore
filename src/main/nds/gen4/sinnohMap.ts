// Une zone de la ROM DS -> carte jouable par la scène 2D (sans les images, qui sont dessinées ailleurs).
import { EMPTY_EVENTS } from '@shared/mapEvents'
import type { MapConnection, MapData, WarpEvent } from '@shared/maps'
import { DYNAMIC_MAP } from '../../../shared/dynamicWarp'
import { SINNOH_HOME_ZONE, sinnohMapId } from '@shared/sinnoh'
import { GEN4_CYCLING_ROAD_ZONE, isGen4Distortion } from '../../../shared/gen4Songs'
import type { NdsRom } from '../ndsRom'
import { distortionLayout, type Layout } from './gen4DistortionMap'
import { distortionArt } from './gen4DistortionArt'
import { distortionSky } from './gen4DistortionSky'
import { distortionShadows } from './gen4DistortionScenes'
import { distortionRides } from './gen4DistortionRides'
import { readEvents, type Door } from './gen4Events'
import { blockAltitude, readPlates, tileHeights } from './gen4Heights'
import { ARCHIVES, readMatrix, readZoneHeaders, type MapMatrix, type ZoneHeader } from './gen4Maps'
import { initIds, parseInitScripts } from './sinnohScenes'
import { sinnohScripts } from './sinnohScripts'
import { readZone, zoneBlocks, type ZoneMap } from './gen4Zone'
import { cellOf, relief, wallCodes } from './sinnohTiles'
import { isHgss } from '../hgss/hgssRom'
import { spinCells } from '../hgss/hgssSpin'

export type SinnohMap = Omit<MapData, 'pngBase64' | 'topPngBase64' | 'sprites' | 'scenery'>

const DYNAMIC = 0xfff // porte dont la destination est choisie pendant le jeu (ascenseurs)
const WEATHER_DARK = 16 // grotte noire sans Flash
const PC_KIND = 0x83

interface World {
  zones: ZoneHeader[]
  doors: (zone: number) => Door[]
  flags: (zone: number) => number // drapeaux de fin d'en-tête (vélo, course...)
}

const worlds = new WeakMap<NdsRom, World>()

function world(rom: NdsRom): World {
  let w = worlds.get(rom)
  if (w) return w
  const zones = readZoneHeaders(rom)
  const cache = new Map<number, Door[]>()
  w = {
    zones,
    doors: (z) => {
      let d = cache.get(z)
      if (!d) cache.set(z, (d = readEvents(rom, zones[z].events).doors))
      return d
    },
    flags: (z) => zones[z].flags
  }
  worlds.set(rom, w)
  return w
}

/** Porte vers une destination variable : la première zone qui mène ici, et sa porte qui le fait. */
function sourceOf(w: World, zone: number): { zone: number; door: number } | null {
  for (const z of w.zones) {
    const at = w.doors(z.id).findIndex((d) => d.zone === zone)
    if (at >= 0) return { zone: z.id, door: at }
  }
  return null
}

function warpsOf(w: World, zone: number, map: ZoneMap): WarpEvent[] {
  // Toutes les portes, dans l'ordre : le numéro d'arrivée est le rang dans cette liste.
  return w.doors(zone).map((d, i) => {
    let to = { zone: d.zone, door: d.door }
    // ascenseur : la sortie est celle que le panneau a choisie, sinon celle par où l'on est entré
    if (d.zone === DYNAMIC) return { x: d.x - map.originX, y: d.z - map.originZ, warpId: d.door, group: DYNAMIC_MAP, index: DYNAMIC_MAP }
    if (d.zone >= w.zones.length) to = sourceOf(w, zone) ?? { zone, door: i }
    return { x: d.x - map.originX, y: d.z - map.originZ, warpId: to.door, ...sinnohMapId(to.zone) }
  })
}

/** Zones voisines : celles qui possèdent un bloc collé à l'un des nôtres dans la même matrice. */
function connectionsOf(w: World, zone: ZoneHeader, m: MapMatrix, map: ZoneMap): MapConnection[] {
  if (!m.zones) return []
  const found = new Map<number, MapConnection>()
  const sides = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]] as const
  for (const b of zoneBlocks(m, zone.id))
    for (const [dir, dx, dz] of sides) {
      const x = b.x + dx
      const z = b.z + dz
      if (x < 0 || z < 0 || x >= m.width || z >= m.height) continue
      const other = m.zones[z * m.width + x]
      if (!other || other === zone.id || found.has(other) || m.lands[z * m.width + x] === 0xffff || w.zones[other]?.matrix !== zone.matrix) continue
      const blocks = zoneBlocks(m, other)
      const at = { x: Math.min(...blocks.map((k) => k.x)) * 32 - map.originX, y: Math.min(...blocks.map((k) => k.z)) * 32 - map.originZ }
      found.set(other, { dir, at, offset: dir === 'up' || dir === 'down' ? at.x : at.y, ...sinnohMapId(other) })
    }
  return [...found.values()]
}

/** Hauteurs possibles de chaque case de la zone (altitude du bloc comprise). */
export function heightsOf(rom: NdsRom, m: MapMatrix, map: ZoneMap): number[][] {
  return map.tiles.map((t, i) => {
    if (!t) return []
    const x = map.originX + (i % map.width)
    const z = map.originZ + Math.floor(i / map.width)
    const block = (z >> 5) * m.width + (x >> 5)
    const up = blockAltitude(m.altitudes?.[block])
    return tileHeights(readPlates(rom, m.lands[block]), x & 31, z & 31).map((h) => h + up)
  })
}

/** Salle à plateforme élévatrice (Ligue, Île de Fer...) : son sol monte, les hauteurs fixes ne disent rien. */
function hasLift(rom: NdsRom, zone: ZoneHeader): boolean {
  const ids = initIds(parseInitScripts(rom.narc(ARCHIVES.scripts)[zone.initScripts]))
  if (!ids.length) return false
  return Object.values(sinnohScripts(rom, zone.id, ids).ir.scripts).some((code) => code.some((i) => i[0] === 'dslift'))
}

export function sinnohMap(rom: NdsRom, zoneId: number): SinnohMap {
  const w = world(rom)
  const zone = w.zones[zoneId]
  if (!zone || zoneId === 0) throw new Error(`zone sans carte : ${zoneId}`)
  const map = readZone(rom, zone)
  const m = readMatrix(rom, zone.matrix)
  const warps = warpsOf(w, zoneId, map)
  const { width, height } = map
  const warped = new Set(warps.filter((p) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height).map((p) => p.y * width + p.x))
  const cells = map.tiles.map((t, i) => cellOf(t, warped.has(i)))
  if (isHgss(rom)) spinCells(cells, map.tiles) // Jadielle : cases flèche

  // Porte posée sur un mur qui n'est pas une vraie porte : porte si on peut y entrer par le bas, sinon case libre.
  for (const i of warped) {
    const c = cells[i]
    if (c.coll !== 1 || c.attr !== 0 || !map.tiles[i]) continue
    const open = (j: number): boolean => cells[j]?.coll === 0 || cells[j]?.coll === 3
    if (open(i + width)) c.attr = 0x69
    else if ([i - width, i - 1, i + 1].some(open)) c.coll = 0
  }

  const collision = cells.map((c) => c.coll)
  const ledges = cells.map((c) => c.ledge)
  // Monde Distorsion : des plateformes à plat, sans relief
  const layout = isGen4Distortion(zoneId) ? distortionLayout(rom, zone) : null
  const { elevations, lift, liftOver, cliffs } = relief(layout ? map.tiles.map(() => []) : heightsOf(rom, m, map), map.tiles, collision, width, true)
  const flags = w.flags(zoneId)
  const lifted = !isHgss(rom) && hasLift(rom, zone)
  return {
    width,
    height,
    collision,
    ledges: ledges.some((l) => l) ? ledges : undefined,
    elevations,
    lift,
    liftOver,
    owned: map.tiles.some((t) => !t) ? map.tiles.map((t) => (t ? 1 : 0)) : undefined,
    wildAttr: cells.map((c) => c.attr),
    walls: wallCodes(cells.map((c, i) => c.closed | (lifted ? 0 : cliffs[i])), width),
    warps,
    connections: layout ? [] : connectionsOf(w, zone, m, map),
    dw: layout ? distortionData(rom, layout) : undefined,
    bikeOk: (flags & 0x1000) !== 0,
    bikeRoad: zoneId === GEN4_CYCLING_ROAD_ZONE && !isHgss(rom) ? map.tiles.map((t) => (t?.kind === ROAD_KIND ? 1 : 0)) : undefined,
    flyOk: (flags & 0x8000) !== 0, // VOL : dehors seulement, comme sur DS
    runOk: (flags & 0x2000) !== 0,
    dark: zone.weather === WEATHER_DARK || undefined,
    mapsec: zone.place,
    objects: [],
    scriptIr: null,
    events: EMPTY_EVENTS,
    anim: null,
    // PC : cases dont le comportement de terrain est celui d'un ordinateur (Centres, chambres)
    pcs: map.tiles.flatMap((t, i) => (t?.kind === PC_KIND ? [{ x: i % width, y: Math.floor(i / width), id: 0 }] : []))
  }
}

const ROAD_KIND = 0x71 // tablier de pont : dans cette zone, seule la piste en est faite

const HERO_HOUSE = 414

/** Case de départ : juste devant la porte de la maison du héros, dans la ville de départ. */
export function sinnohHome(rom: NdsRom): { zone: number; x: number; y: number } {
  const zone = SINNOH_HOME_ZONE
  const home = sinnohMapId(HERO_HOUSE)
  const door = sinnohMap(rom, zone).warps.find((p) => p.group === home.group && p.index === home.index)
  if (!door) throw new Error('porte de la maison du héros introuvable')
  return { zone, x: door.x, y: door.y + 1 }
}

/** Monde Distorsion : les passages de la carte à plat, et ses images tirées de la ROM. */
function distortionData(rom: NdsRom, layout: Layout): NonNullable<MapData['dw']> {
  const rides = distortionRides(rom, layout).all
  return { ...layout.dw, rides, art: distortionArt(rom, layout, rides), sky: distortionSky(rom), shadows: distortionShadows(rom, layout) }
}
