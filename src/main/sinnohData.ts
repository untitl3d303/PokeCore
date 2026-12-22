// Sinnoh : tout ce qui vient de la ROM DS pour jouer (carte, départ, noms de lieux). Le reste vient de la ROM GBA.
import { tr } from '@shared/lang/tr'
import type { MapData, MapDataResult } from '@shared/maps'
import { EMPTY_EVENTS } from '@shared/mapEvents'
import type { SaveLocation } from '@shared/mon'
import { SINNOH_HOME_ZONE, sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { cacheDirFor } from './mapCache'
import { openNds, type NdsRom } from './nds/ndsRom'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { getSinnohImages } from './nds/gen4/sinnohImages'
import { closeVoid } from './nds/gen4/roomEdge'
import { sinnohHome, sinnohMap } from './nds/gen4/sinnohMap'
import { sinnohSheets } from './nds/gen4/sinnohSheets'
import { listRoms, romPathOf } from './romStore'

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

export async function getSinnohMapData(romPath: string, sha1: string, group: number, index: number, girl: boolean): Promise<MapDataResult> {
  try {
    const rom = openRom(romPath)
    const zone = sinnohZone(group, index)
    const images = await getSinnohImages(romPath, cacheDirFor(sha1), zone)
    const base = sinnohMap(rom, zone)
    const map: MapData = {
      ...base,
      // ni habitants, ni scripts, ni sauvages, ni météo (les numéros de la ROM DS ne sont pas ceux de la GBA)
      weather: undefined,
      dark: undefined, // grottes éclairées tant que Flash ne peut pas être appris
      wildRates: undefined,
      objects: [],
      events: EMPTY_EVENTS,
      scriptIr: null,
      anim: null,
      pcs: [],
      view: images.view,
      collision: closeVoid(base, images.view),
      sprites: sinnohSheets(rom, girl),
      pngBase64: images.png.toString('base64'),
      topPngBase64: images.top ? images.top.toString('base64') : null,
      scenery: images.scenery.map((s) => ({ x: s.x, y: s.y, pngBase64: s.png.toString('base64'), topPngBase64: s.top ? s.top.toString('base64') : null }))
    }
    return { status: 'ok', map }
  } catch (e) {
    console.error(`Sinnoh, zone ${group}-${index} :`, e)
    return { status: 'error', message: tr('Carte de Sinnoh illisible : réimporte ta ROM Platine.', 'Could not read this Sinnoh map: re-import your Platinum ROM.') }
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
