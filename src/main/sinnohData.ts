// Sinnoh : tout ce qui vient de la ROM DS pour jouer (carte, départ, noms de lieux). Le reste vient de la ROM GBA.
import { seenZones } from '@shared/coop/seenZones'
import { tr } from '@shared/lang/tr'
import { DS_FOG, DS_SKY } from '@shared/sinnohField'
import { WEATHER } from '@shared/weather'
import type { MapData, MapDataResult } from '@shared/maps'
import type { SaveLocation } from '@shared/mon'
import { SINNOH_HOME_ZONE, sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { cacheDirFor } from './mapCache'
import { openNds, type NdsRom } from './nds/ndsRom'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { getSinnohImages, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { closeVoid } from './nds/gen4/roomEdge'
import { sinnohNewStart, sinnohRivalName } from './nds/gen4/sinnohNewGame'
import { sinnohHome, sinnohMap, type SinnohMap } from './nds/gen4/sinnohMap'
import { gymData, gymPresses } from './nds/gen4/gen4GymData'
import { sinnohPeople, type SinnohPeople } from './nds/gen4/sinnohPeople'
import { sinnohStartState } from './nds/gen4/sinnohScripts'
import { sinnohWildRates } from './nds/gen4/gen4Wild'
import { sinnohSheets } from './nds/gen4/sinnohSheets'
import { flySpots } from './nds/gen4/sinnohFly'
import { listRoms, romPathOf } from './romStore'
import { loadSave } from './saveStore'

// La ROM reste ouverte d'une carte à l'autre (les archives sont gardées en mémoire par le lecteur).
let opened: { path: string; rom: NdsRom } | null = null
function openRom(path: string): NdsRom {
  if (opened?.path !== path) {
    opened?.rom.close()
    opened = null
    opened = { path, rom: openNds(path) }
  }
  return opened.rom
}

// ROM Platine importée et intacte, ouverte ; null sinon.
async function platinum(): Promise<{ rom: NdsRom; sha1: string } | null> {
  const info = (await listRoms()).sinnoh
  const path = info ? await romPathOf('sinnoh') : null
  if (!info || !path) return null
  try {
    return { rom: openRom(path), sha1: info.sha1 }
  } catch {
    return null
  }
}

/** ROM Platine importée et ouverte (noms, images et cris 387-493 sans Blanc 2) ; null sinon. */
export async function platinumRom(): Promise<NdsRom | null> {
  return (await platinum())?.rom ?? null
}

const inhabited = new WeakMap<NdsRom, Map<number, SinnohPeople | null>>()

/** Habitants et panneaux d'une zone, ceux de la ROM ; null si illisibles (la carte reste jouable). */
function peopleOf(rom: NdsRom, zone: number, base: SinnohMap): SinnohPeople | null {
  let zones = inhabited.get(rom)
  if (!zones) inhabited.set(rom, (zones = new Map()))
  let found = zones.get(zone)
  if (found === undefined) {
    try {
      found = sinnohPeople(rom, zone, base)
    } catch (e) {
      console.error(`Sinnoh, habitants de la zone ${zone} :`, e)
      found = null
    }
    zones.set(zone, found)
  }
  return found
}

/** Drapeaux et variables d'une partie qui commence ; null sans ROM Platine lisible. */
export async function sinnohInitialState(): Promise<{ flags: number[]; vars: Record<number, number> } | null> {
  const p = await platinum()
  if (!p) return null
  try {
    return sinnohStartState(p.rom)
  } catch (e) {
    console.error('Sinnoh, état de départ illisible :', e)
    return null
  }
}

export async function getSinnohMapData(romPath: string, sha1: string, group: number, index: number, girl: boolean): Promise<MapDataResult> {
  try {
    const rom = openRom(romPath)
    const zone = sinnohZone(group, index)
    const images = await getSinnohImages(romPath, cacheDirFor(sha1), zone)
    const base = sinnohMap(rom, zone)
    const people = peopleOf(rom, zone, base)
    const map: MapData = {
      ...base,
      // météo : numéros du moteur (brouillard, pluie, neige, cendres, sable) ; les grottes noires gardent `dark`
      weather: DS_FOG.includes(readZoneHeaders(rom)[zone].weather) ? WEATHER.fogHorizontal : DS_SKY[readZoneHeaders(rom)[zone].weather],
      dsField: people?.fieldScripts,
      dsGym: ((g) => g && { ...g, presses: gymPresses(people) })(gymData(rom, zone)),
      wildRates: sinnohWildRates(rom, zone),
      objects: people?.objects ?? [],
      events: { coords: people?.coords ?? [], bgs: people?.bgs ?? [], scripts: people?.mapScripts ?? { frame: [], warp: [] } },
      heroGirl: girl,
      scriptIr: people?.scriptIr ?? null,
      counters: people?.counters,
      anim: null,
      pcs: base.pcs,
      // Monde Distorsion : les murs dépliés sortent du décor dessiné, la caméra suit toute la carte
      view: base.dw ? undefined : images.view,
      collision: closeVoid(base, base.dw ? undefined : images.view),
      sprites: { ...sinnohSheets(rom, girl), ...people?.sprites },
      pngBase64: images.png.toString('base64'),
      doors: sinnohDoors(images.doors, base.warps),
      sinnohAnim: sinnohAnimOf(images.anim),
      sinnohAnimPending: images.pending,
      topPngBase64: images.top ? images.top.toString('base64') : null,
      scenery: images.scenery.map((s) => ({ x: s.x, y: s.y, pngBase64: s.png.toString('base64'), topPngBase64: s.top ? s.top.toString('base64') : null }))
    }
    return { status: 'ok', map }
  } catch (e) {
    console.error(`Sinnoh, zone ${group}-${index} :`, e)
    return { status: 'error', message: tr('Carte de Sinnoh illisible : réimporte ta ROM Platine.', 'Could not read this Sinnoh map: re-import your Platinum ROM.') }
  }
}

/** Début d'une nouvelle partie (la chambre) et nom proposé pour le rival, lus dans la ROM ; null sans ROM. */
export async function sinnohNewGame(): Promise<{ location: SaveLocation; rivalName: string | null; introVar?: number } | null> {
  const p = await platinum()
  if (!p) return null
  try {
    const start = sinnohNewStart(p.rom)
    const intro = sinnohPeople(p.rom, start.zone, sinnohMap(p.rom, start.zone)).mapScripts.frame[0]?.var
    return { location: { ...sinnohMapId(start.zone), x: start.x, y: start.y }, rivalName: sinnohRivalName(p.rom), introVar: intro }
  } catch (e) {
    console.error('Sinnoh, début de partie introuvable :', e)
    return null
  }
}

// Case de départ d'une nouvelle partie : devant la maison, dans la ville de départ.
export async function sinnohStart(): Promise<SaveLocation | null> {
  const p = await platinum()
  if (!p) return null
  try {
    const home = sinnohHome(p.rom)
    return { ...sinnohMapId(home.zone), x: home.x, y: home.y }
  } catch (e) {
    console.error('Sinnoh, départ introuvable (zone ' + SINNOH_HOME_ZONE + ') :', e)
    return null
  }
}

export interface SinnohPlaces {
  labels: Record<string, string> // « groupe-numéro » -> nom du lieu
  zones: Record<string, number> // « groupe-numéro » -> numéro du lieu (comme le mapsec des cartes GBA)
}

export interface FlyTarget {
  name: string
  group: number
  index: number
  x: number
  y: number
}

/** Villes où Vol peut mener : celles dont on a déjà visité le lieu (une par lieu). */
export async function sinnohFly(): Promise<FlyTarget[]> {
  const p = await platinum()
  if (!p) return []
  const save = await loadSave()
  const seen = new Set(seenZones(save, (await sinnohPlaces()).zones))
  const names = readGen4Names(p.rom).places
  const out = new Map<number, FlyTarget>()
  for (const s of flySpots(p.rom))
    if (seen.has(s.place) && !out.has(s.place)) out.set(s.place, { name: names[s.place], ...sinnohMapId(s.zone), x: s.x, y: s.y })
  return [...out.values()]
}

let places: (SinnohPlaces & { sha1: string }) | null = null

export async function sinnohPlaces(): Promise<SinnohPlaces> {
  const p = await platinum()
  if (!p) return { labels: {}, zones: {} }
  if (places?.sha1 !== p.sha1) {
    const names = readGen4Names(p.rom).places
    const out: SinnohPlaces = { labels: {}, zones: {} }
    for (const h of readZoneHeaders(p.rom)) {
      const { group, index } = sinnohMapId(h.id)
      if (names[h.place]) out.labels[`${group}-${index}`] = names[h.place]
      out.zones[`${group}-${index}`] = h.place
    }
    places = { ...out, sha1: p.sha1 }
  }
  return places
}
