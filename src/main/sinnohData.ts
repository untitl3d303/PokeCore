// Sinnoh et Johto : tout ce qui vient de la ROM DS pour jouer (carte, départ, noms de lieux). Johto (HeartGold) a le même
// moteur : sa ROM est lue par les mêmes fonctions (nds/hgss/hgssRom).
import { johtoCostume, johtoDecor } from './nds/hgss/hgssDecor'
import { seenZones } from '@shared/coop/seenZones'
import { tr } from '@shared/lang/tr'
import { DS_FOG, DS_SKY } from '@shared/sinnohField'
import { dailyWeather, zoneAmbience } from './nds/gen4/gen4Ambience'
import { DIPLOMA_ZONE, diplomaImages } from './nds/gen4/gen4Diploma'
import { HGSS_DIPLOMA_ZONE, hgssDiplomaImages } from './nds/hgss/hgssDiploma'
import { PET_NO_BURROW } from '@shared/johtoFollower'
import { WEATHER } from '@shared/weather'
import type { MapData, MapDataResult } from '@shared/maps'
import type { SaveLocation } from '@shared/mon'
import { SINNOH_HOME_ZONE, sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { join } from 'path'
import { cacheDirFor } from './mapCache'
import { SEABREAK_DIR, isSeabreakZone, seabreakRom } from './nds/gen4/sinnohSeabreak'
import type { NdsRom } from './nds/ndsRom'
import { ANTENNA_DIR, antennaRom, isAntennaGone } from './nds/hgss/hgssAntenna'
import { LAKE_DIR, isLakeLow, isTideZone, lakeRom } from './nds/hgss/hgssLake'
import { hgssArt } from './nds/hgss/hgssArt'
import { johtoGymScripts, johtoIceBlocks, johtoRockHoles } from './nds/hgss/johtoGymRoutes'
import { johtoLoadWeather } from './nds/hgss/hgssWeather'
import { isHgss, openGen4 } from './nds/hgss/hgssRom'
import { hgssNewStart } from './nds/hgss/hgssStart'
import { dsRegion, isJohto } from './sinnohPlay'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { johtoSafariMap } from './johtoSafariMap'
import { marshData } from './nds/gen4/gen4Marsh'
import { soundPlates } from './nds/gen4/dsSoundPlates'
import { getSinnohImages, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { flattenUpper } from '../shared/johtoFloors'
import { dsCentreArt } from './nds/gen4/gen4PcArt'
import { gen4Daylight } from './nds/gen4/gen4Daylight'
import { sinnohDoors } from './nds/gen4/sinnohDoors'
import { closeVoid } from './nds/gen4/roomEdge'
import { sinnohNewStart, sinnohRivalName } from './nds/gen4/sinnohNewGame'
import { sinnohHome, sinnohMap, type SinnohMap } from './nds/gen4/sinnohMap'
import { gymData, gymPresses } from './nds/gen4/gen4GymData'
import { gymRelief, hasGymWater } from './nds/gen4/gen4GymWater'
import { sinnohPeople, type SinnohPeople } from './nds/gen4/sinnohPeople'
import { villaRoom } from './nds/gen4/gen4Gifts'
import { VILLA_FLAG, VILLA_ZONE } from '@shared/dsGifts'
import { sinnohFlag } from '@shared/sinnohFlags'
import { sinnohStartState } from './nds/gen4/sinnohScripts'
import { sinnohWildRates } from './nds/gen4/gen4Wild'
import { sinnohSheets } from './nds/gen4/sinnohSheets'
import { isUnderZone } from '../shared/sinnohUnder'
import { underMapData } from './sinnohUnderData'
import { flySpots } from './nds/gen4/sinnohFly'
import { hgssFlySpots } from './nds/hgss/hgssFly'
import { listRoms, romPathOf } from './romStore'
import { loadSave } from './saveStore'

// La ROM reste ouverte d'une carte à l'autre (les archives sont gardées en mémoire par le lecteur).
let opened: { path: string; rom: NdsRom } | null = null
function openRom(path: string): NdsRom {
  if (opened?.path !== path) {
    opened?.rom.close()
    opened = null
    const rom = openGen4(path)
    opened = { path, rom: isHgss(rom) ? hgssArt(rom) : rom }
  }
  return opened.rom
}

// ROM DS de la partie (Platine ou HeartGold ; Platine hors partie DS) importée et intacte, ouverte ; null sinon.
async function platinum(): Promise<{ rom: NdsRom; sha1: string } | null> {
  const region = dsRegion()
  const info = (await listRoms())[region]
  const path = info ? await romPathOf(region) : null
  if (!info || !path) return null
  try {
    return { rom: openRom(path), sha1: info.sha1 }
  } catch {
    return null
  }
}

/** ROM DS de la partie, ouverte : Platine, ou HeartGold à Johto (noms, images et cris 387-493 sans Blanc 2) ; null sinon. */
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
    const zone = sinnohZone(group, index)
    if (isUnderZone(zone)) return { status: 'ok', map: await underMapData(openRom(romPath), romPath, sha1, zone, girl) } // Souterrain
    const park = await johtoSafariMap(openRom(romPath), romPath, cacheDirFor(sha1), zone) // Parc Safari : zones de la partie
    let rom = park?.rom ?? openRom(romPath)
    // stèle gravée : la route 224 sert ses terrains « chemin ouvert » (images dans un sous-dossier du cache)
    let cacheDir = park?.cacheDir ?? cacheDirFor(sha1)
    if (!park && !isHgss(rom) && isSeabreakZone(rom, zone) && (await loadSave()).sinnohSeabreak) {
      rom = seabreakRom(rom)
      cacheDir = join(cacheDir, SEABREAK_DIR)
    }
    // Acajou, repaire vidé : l'arbre à antenne n'est plus là
    if (!park && isHgss(rom) && isAntennaGone(rom, zone, (await loadSave()).story.flags)) {
      rom = antennaRom(rom)
      cacheDir = join(cacheDir, ANTENNA_DIR)
    }
    // Lac Colère et route 43 : eau basse le mercredi (une case devenue eau ou sol remet le héros à Surfer ou à pied)
    if (!park && isHgss(rom) && isLakeLow(rom, zone, (await loadSave()).story.flags, new Date())) {
      rom = lakeRom(antennaRom(rom))
      cacheDir = join(cacheDir, LAKE_DIR)
    }
    const images = await getSinnohImages(park?.path ?? romPath, cacheDir, zone)
    const base = sinnohMap(rom, zone)
    const johto = isHgss(rom) // Johto : ni arènes ni histoire pour l'instant
    const people = peopleOf(rom, zone, base)
    const header = readZoneHeaders(rom)[zone]
    const dsWeather = johto ? header.weather : dailyWeather(rom, header.weather, new Date()) // 32 à 36 : météo du jour
    const sky = DS_FOG.includes(dsWeather) ? WEATHER.fogHorizontal : DS_SKY[dsWeather]
    const gym = johto ? undefined : gymData(rom, zone)
    if (gym?.art && hasGymWater(rom, zone)) gym.art.relief = gymRelief(rom, zone, gym, base)
    const map: MapData = {
      ...base,
      // météo : numéros du moteur (brouillard, pluie, neige, cendres, sable) ; les grottes noires gardent `dark`
      // Johto : conditions d'arrivée du jeu (Lac Colère le mercredi, poussière de diamant)
      weather: johto ? johtoLoadWeather(header.name, sky, (await loadSave()).story.flags, new Date()) : sky,
      dsAmbience: johto ? undefined : zoneAmbience(rom, header, dsWeather),
      dsFollow: johto ? (header.follow ?? 0) | (header.name.startsWith('D17R') ? PET_NO_BURROW : 0) : undefined,
      dsField: people?.fieldScripts, // Johto : vide tant que sinnohPeople n'y met rien
      dsGym: gym && { ...gym, presses: gymPresses(people) },
      dsMarsh: marshData(rom, zone),
      dsPlates: soundPlates(rom, zone),
      wildRates: sinnohWildRates(rom, zone),
      objects: people?.objects ?? [],
      iceBlocks: johto ? johtoIceBlocks(people?.objects ?? []) : undefined,
      ...(johto && people ? johtoRockHoles(people.objects, people.coords) : {}),
      events: { coords: people?.coords ?? [], bgs: people?.bgs ?? [], scripts: people?.mapScripts ?? { frame: [], warp: [] } },
      heroGirl: girl,
      scriptIr: people && johto ? johtoGymScripts(rom, zone, people.coords, people.scriptIr) : people?.scriptIr ?? null,
      counters: people?.counters,
      tide: isHgss(rom) && isTideZone(rom, zone) ? true : undefined,
      headbuttTrees: people?.headbuttTrees,
      anim: null,
      pcs: base.pcs,
      ...dsCentreArt(rom, zone),
      // Monde Distorsion : les murs dépliés sortent du décor dessiné, la caméra suit toute la carte
      view: base.dw ? undefined : images.view,
      collision: closeVoid(base, base.dw ? undefined : images.view),
      sprites: { ...sinnohSheets(rom, girl), ...people?.sprites, ...(johto ? johtoCostume(rom, girl) : {}) },
      johtoDecor: johto ? johtoDecor(rom, zone, people) : undefined,
      pngBase64: images.png.toString('base64'),
      doors: sinnohDoors(images.doors, base.warps),
      sinnohAnim: sinnohAnimOf(images.anim),
      sinnohAnimPending: images.pending,
      daylight: gen4Daylight(rom, header.area),
      // Verchamps : ce qui passe devant change avec l'eau (dsGym.art.relief)
      topPngBase64: images.top && !gym?.art?.relief ? images.top.toString('base64') : null,
      scenery: images.scenery.map((s) => ({ x: s.x, y: s.y, pngBase64: s.png.toString('base64'), topPngBase64: s.top ? s.top.toString('base64') : null }))
    }
    const floors = map.johtoDecor?.floors // Mauville : la passerelle est dessinée à la hauteur de la fosse
    if (floors) Object.assign(map, { lift: map.lift && flattenUpper(map.lift, floors), liftOver: map.liftOver && flattenUpper(map.liftOver, floors) })
    if (!johto && header.name === DIPLOMA_ZONE) map.dsDiploma = diplomaImages(rom, (await loadSave()).trainerName)
    if (johto && header.name === HGSS_DIPLOMA_ZONE) {
      try { map.dsDiploma = hgssDiplomaImages(rom, (await loadSave()).trainerName) } catch (e) { console.error('[johto] diplômes illisibles :', e) }
    }
    if (!johto && header.name === VILLA_ZONE) furnishVilla(rom, map, people, (await loadSave()).story.flags)
    return { status: 'ok', map }
  } catch (e) {
    console.error(`Sinnoh, zone ${group}-${index} :`, e)
    return { status: 'error', message: isJohto()
      ? tr('Carte de Johto illisible : réimporte ta ROM HeartGold.', 'Could not read this Johto map: re-import your HeartGold ROM.')
      : tr('Carte de Sinnoh illisible : réimporte ta ROM Platine.', 'Could not read this Sinnoh map: re-import your Platinum ROM.') }
  }
}

/** Villa : meubles achetés dessinés, leurs cases bouchées et leur script à l'examen. */
function furnishVilla(rom: NdsRom, map: MapData, people: SinnohPeople | null, flags: number[]): void {
  const set = new Set(flags)
  const { pieces, solid } = villaRoom(rom, (kind) => set.has(sinnohFlag(VILLA_FLAG + kind)))
  map.dsVilla = pieces
  if (!solid.length) return
  map.collision = map.collision.slice()
  const bgs = [...(map.events?.bgs ?? [])]
  for (const { x, y, script } of solid) {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue
    map.collision[y * map.width + x] = 1
    const at = people?.villaScripts?.[script]
    if (at) bgs.push({ x, y, kind: 0, script: at })
  }
  if (map.events) map.events = { ...map.events, bgs }
}

/** Début d'une nouvelle partie (la chambre) et nom proposé pour le rival, lus dans la ROM ; null sans ROM. */
export async function sinnohNewGame(): Promise<{ location: SaveLocation; rivalName: string | null; introVar?: number } | null> {
  const p = await platinum()
  if (!p) return null
  try {
    if (isHgss(p.rom)) {
      const room = hgssNewStart(p.rom)
      return { location: { ...sinnohMapId(room.zone), x: room.x, y: room.y }, rivalName: null }
    }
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
    const home = isHgss(p.rom) ? hgssNewStart(p.rom).home : sinnohHome(p.rom)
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
  for (const s of (isHgss(p.rom) ? hgssFlySpots : flySpots)(p.rom))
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
