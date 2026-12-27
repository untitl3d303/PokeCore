// Unys : tout ce qui vient de la ROM Blanc 2 pour jouer (carte, départ, noms de lieux, retour au Centre).
// Pendant de sinnohData, pour la 5e génération. La ROM est aussi celle des images et des combats (nds/dsStore).
import { unysMarkArrival } from './nds/gen5/gen5TownMap'
import { PANEL_SHIP, unysPanels } from './nds/gen5/unysPanels'
import { tr } from '@shared/lang/tr'
import type { MapData, MapDataResult } from '@shared/maps'
import type { SaveData, SaveLocation } from '@shared/mon'
import { sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { EMPTY_EVENTS, type MapEvents } from '@shared/mapEvents'
import { unysLook } from '@shared/unysLooks'
import { unysFlag, unysMatrixEvents, UNYS_RESERVED, unysVar } from '@shared/unysFlags'
import type { ScriptIR } from '@shared/scriptIr'
import { unysSeason, type UnysSeason } from '@shared/unysSeason'
import { cacheDirFor } from './mapCache'
import { readGen5Respawns, readGen5Start } from './nds/gen5/gen5Start'
import { readGen5Places } from './nds/gen5/gen5Zones'
import { getUnysImages } from './nds/gen5/unysImages'
import { unysFrame, unysMap, unysZones, type UnysMap } from './nds/gen5/unysMap'
import { wideWarps } from './nds/gen5/unysWarps'
import { readGen5Events } from './nds/gen5/gen5Events'
import { whiteZone } from './nds/gen5/gen5Version'
import { unysOpening } from './nds/gen5/unysReserve'
import { unysPartners } from './nds/gen5/unysPartners'
import { sceneScripts, unysCoords, unysMapScripts } from './nds/gen5/unysScenes'
import { unysActorSheet, unysPeople, unysScriptIds, type UnysPeople } from './nds/gen5/unysPeople'
import { unysScripts } from './nds/gen5/unysScripts'
import { COASTER, unysCoaster } from './nds/gen5/unysCoaster'
import { RAFT_GYM, unysRafts } from './nds/gen5/unysRafts'
import { unysStatueEdges } from './nds/gen5/unysStatueEdges'
import { gen5DarkRadii, readGen5Dark } from './nds/gen5/gen5Dark'
import { STATUE_GYM, unysStatueFlat, unysStatueScripts } from './nds/gen5/unysStatues'
import { unysRuinIds, unysRuins, widenBlocks } from './nds/gen5/unysRuins'
import { PAD_GYM, unysPads } from './nds/gen5/unysPads'
import { ICE_GYM, unysIcirrus } from './nds/gen5/unysIcirrus'
import { STONE_CAVE, unysStones } from './nds/gen5/unysStones'
import { unysCocoons } from './nds/gen5/unysCocoons'
import { unysBoulders } from './nds/gen5/unysBoulders'
import { WIND_GYM, unysWind } from './nds/gen5/unysWind'
import type { UnysPlace } from '../shared/unysPlace'
import { readGen5Zones } from './nds/gen5/gen5Zones'
import { HOLLOW_SCRIPTS, HOLLOW_ZONE } from './nds/gen5/unysHollow'
import { withHollow } from './unysHollows'
import { TREE_SCRIPTS, TREE_ZONES } from './nds/gen5/unysOpsTree'
import { withTree } from './unysTreeRooms'
import { hasPassengers, withPassengers } from './unysPassengerRooms'
import { COCOON_GYM, COCOON_HEART, extraFloors } from './nds/gen5/unysFloors'
import { loadSave } from './saveStore'
import { unysClimbs } from './unysWild'
import { unysSheets } from './nds/gen5/unysSheets'
import { unysWeather } from './nds/gen5/gen5Weather'
import { openNds, type NdsRom } from './nds/ndsRom'
import { listRoms, romPathOf } from './romStore'
import type { SinnohPlaces } from './sinnohData'
import { sinnohGirl } from './sinnohPlay'
import { unysSubwaySheets } from './unysSubwayView'
import { unysPronoun } from './unysPronoun'

interface Opened {
  path: string
  sha1: string
  rom: NdsRom
}

let opened: Opened | null = null

async function open(): Promise<Opened | null> {
  const info = (await listRoms()).unys
  const path = info ? await romPathOf('unys') : null
  if (!info || !path) return null
  if (opened?.path !== path || opened.sha1 !== info.sha1) {
    opened?.rom.close()
    opened = null
    try {
      opened = { path, sha1: info.sha1, rom: openNds(path) }
    } catch {
      return null
    }
  }
  return opened
}

/** La même avec son chemin et son empreinte (cache des images). */
export const unysOpened = (): Promise<Opened | null> => open()

/** ROM Blanc 2 de la région d'Unys, ouverte ; null si elle manque. */
export const unysRom = async (): Promise<NdsRom | null> => (await open())?.rom ?? null

const unysPlaceOf = (rom: NdsRom, zone: number, season: number): UnysPlace => {
  const z = readGen5Zones(rom)[whiteZone(zone)]
  return { icon: z.icon, display: z.label ?? 1, season }
}

/** Lecture dans la ROM ; null sans ROM ou si elle échoue (l'erreur est notée). */
async function read<T>(what: string, f: (rom: NdsRom) => T): Promise<T | null> {
  const rom = await unysRom()
  if (!rom) return null
  try {
    return f(rom)
  } catch (e) {
    console.error(`Unys, ${what} :`, e)
    return null
  }
}

const SPOT_ITEM_SCRIPT = 0x2795 // script commun du jeu : « objet trouvé » d'une tache
type Inhabited = Pick<UnysPeople, 'objects' | 'bgs' | 'sprites'> & Pick<MapEvents, 'coords' | 'scripts'> & Pick<MapData, 'unysPartners' | 'unysWind' | 'unysRuins'> & { collision?: number[]; flat?: Partial<MapData>; ir: ScriptIR | null; hollowEntry?: (script: number) => number; treeEntry?: (script: number) => number; carEntry?: (script: number) => number; spotEntry?: number }
const inhabited = new WeakMap<NdsRom, Map<string, Inhabited>>()

/** Habitants, panneaux et dialogues d'une zone ; aucun s'ils sont illisibles (la carte reste jouable). */
function peopleOf(rom: NdsRom, zone: number, season: UnysSeason, base: UnysMap, changed: readonly number[]): Inhabited {
  let zones = inhabited.get(rom)
  if (!zones) inhabited.set(rom, (zones = new Map()))
  const key = `${zone}-${season}-${changed.join()}`
  let found = zones.get(key)
  if (!found) {
    try {
      const events = readGen5Events(rom, unysZones(rom)[whiteZone(zone)])
      const frame = unysFrame(rom, zone, season, changed)
      const hollowIds = whiteZone(zone) === HOLLOW_ZONE ? HOLLOW_SCRIPTS : []
      const tree = TREE_ZONES.includes(whiteZone(zone))
      const scripts = unysScripts(rom, whiteZone(zone), [...(tree ? TREE_SCRIPTS : []), ...unysScriptIds(rom, zone), ...sceneScripts(events), ...hollowIds, ...unysRuinIds(whiteZone(zone)), SPOT_ITEM_SCRIPT])
      const people = unysPeople(rom, zone, base, frame, scripts.entry)
      const mates = unysPartners(rom, whiteZone(zone))
      const rides = [COCOON_GYM, COCOON_HEART].includes(whiteZone(zone)) ? unysCocoons(rom, zone, whiteZone(zone) === COCOON_GYM ? scripts : unysScripts(rom, COCOON_GYM, [])) : whiteZone(zone) === COASTER ? unysCoaster(rom, base, scripts) : null
      const pads = whiteZone(zone) === PAD_GYM ? unysPads(rom) : null
      const ice = whiteZone(zone) === ICE_GYM ? unysIcirrus(rom) : null
      const stones = STONE_CAVE.includes(whiteZone(zone)) ? unysStones(rom, whiteZone(zone), base, people.objects.filter((o) => !o.flag).map((o) => ({ x: o.x, z: o.y }))) : null
      const boulders = unysBoulders(rom, whiteZone(zone), base, people.objects)
      const rafts = whiteZone(zone) === RAFT_GYM ? unysRafts(rom, base) : null
      const statues = whiteZone(zone) === STATUE_GYM ? { ...unysStatueScripts(rom), ...unysStatueFlat(rom, base) } : null
      const edges = statues ? unysStatueEdges(rom, base, statues.collision) : null
      const panels = whiteZone(zone) === PANEL_SHIP ? unysPanels(rom, base) : null
      const placed = stones ?? boulders ?? rafts ?? statues ?? panels // remis en place à l'entrée
      const wind = whiteZone(zone) === WIND_GYM ? unysWind(rom, base.width, scripts.entry) : null
      const onMap = unysMapScripts(events.initScripts, scripts.entry)
      for (const model of scripts.created) {
        const sheet = people.sprites[unysLook(model)] ?? unysActorSheet(rom, model)
        if (sheet) people.sprites[unysLook(model)] = sheet
      }
      unysSubwaySheets(rom, scripts, people.sprites)
      const ruins = unysRuins(rom, whiteZone(zone), events, frame, scripts.entry)
      found = {
        ...people,
        sprites: { ...mates.sprites, ...people.sprites, ...stones?.sprites, ...boulders?.sprites, ...rafts?.sprites, ...panels?.sprites },
        objects: [...people.objects, ...(stones?.objects ?? []), ...(boulders?.objects ?? []), ...(rafts?.objects ?? []), ...(panels?.objects ?? [])],
        coords: [...(ice?.coords ?? []), ...unysCoords(ruins?.triggers ?? events.triggers, frame, scripts.entry, zone), ...(rides?.coords ?? []), ...(pads?.coords ?? []), ...(stones?.coords ?? []), ...(boulders?.coords ?? []), ...(rafts?.coords ?? []), ...(edges?.coords ?? []), ...(panels?.coords ?? [])],
        // un script réservé par le précédent passe avant les scènes de la carte
        scripts: { ...onMap, ...(placed ? { resume: placed.resume } : {}), frame: [...scripts.reserved.map((r) => ({ var: UNYS_RESERVED, ...r })), ...onMap.frame] },
        unysPartners: mates.partners,
        ...(ruins?.ruins ? { unysRuins: ruins.ruins } : {}),
        ...(ruins?.bgs.length ? { bgs: [...people.bgs, ...ruins.bgs] } : {}),
        ...(wind ? { unysWind: wind.wind } : {}),
        ...(boulders ? { collision: boulders.collision } : {}),
        ...(ice ? { collision: base.collision.map((c, i) => (ice.blocked.includes(i) ? 1 : c)) } : {}),
        ...(panels ? { flat: panels.flat } : {}),
        ...(statues ? { flat: { collision: statues.collision, lift: statues.lift, liftOver: statues.lift, walls: statues.walls, elevations: statues.elevations } } : {}),
        hollowEntry: hollowIds.length ? scripts.entry : undefined,
        treeEntry: tree ? scripts.entry : undefined,
        carEntry: hasPassengers(scripts.ir) ? scripts.entry : undefined,
        spotEntry: scripts.entry(SPOT_ITEM_SCRIPT),
        ir: { ...scripts.ir, scripts: { ...mates.scripts, ...rides?.scripts, ...pads?.scripts, ...ice?.scripts, ...stones?.scripts, ...boulders?.scripts, ...rafts?.scripts, ...statues?.scripts, ...edges?.scripts, ...panels?.scripts, ...wind?.scripts, ...wideWarps(scripts.ir.scripts, base.warps, events.warps.length) }, texts: { ...mates.texts, ...scripts.ir.texts } }
      }
      // Ruines des Abysses : barrages larges, scripts à nous
      if (ruins) {
        const wide = widenBlocks(events, found.objects, { ...found.ir!.scripts, ...ruins.scripts })
        Object.assign(found, { objects: wide.objects, ir: { ...found.ir!, scripts: wide.scripts } })
      }
    } catch (e) {
      console.error(`Unys, habitants de la zone ${zone} :`, e)
      found = { objects: [], bgs: [], sprites: {}, coords: [], scripts: EMPTY_EVENTS.scripts, ir: null }
    }
    zones.set(key, found)
  }
  return found
}

/** Évènements arrivés dans la partie en cours, qui changent des morceaux de carte (commande 218). */
export const unysChanges = async (): Promise<number[]> => unysMatrixEvents((await loadSave()).story.vars)

export async function getUnysMapData(group: number, index: number): Promise<MapDataResult> {
  const o = await open()
  if (!o) return { status: 'error', message: tr('Il faut la ROM Blanc 2 pour jouer à Unys.', 'You need the White 2 ROM to play in Unova.') }
  try {
    const zone = sinnohZone(group, index)
    const season = unysSeason()
    const changed = await unysChanges()
    const base: UnysMap = unysMap(o.rom, zone, season, changed)
    const images = await getUnysImages(o.path, cacheDirFor(o.sha1), zone, season, changed)
    const girl = sinnohGirl()
    const people = peopleOf(o.rom, zone, season, base, changed)
    const map: MapData = {
      ...base,
      ...(people.collision ? { collision: people.collision } : {}),
      ...people.flat,
      dark: readGen5Dark(o.rom).has(whiteZone(zone)) || undefined,
      darkRadii: readGen5Dark(o.rom).has(whiteZone(zone)) ? gen5DarkRadii(o.rom) : undefined,
      weather: unysWeather(o.rom, zone, new Date()),
      objects: people.objects,
      events: { bgs: people.bgs, coords: people.coords, scripts: people.scripts },
      unysPartners: people.unysPartners,
      unysWind: people.unysWind,
      unysRuins: people.unysRuins,
      unysWild: unysClimbs(o.rom, group, index),
      unysSpotScript: people.spotEntry || undefined,
      unysPlace: unysPlaceOf(o.rom, zone, season),
      scriptIr: people.ir,
      heroGirl: girl,
      heroPronoun: unysPronoun(),
      sinnohAnimPending: true, // l'eau et les portes arrivent après (unysMoving)
      view: images.view,
      sprites: { ...unysSheets(o.rom, girl), ...people.sprites },
      pngBase64: images.png.toString('base64'),
      topPngBase64: images.top ? images.top.toString('base64') : null,
      scenery: images.scenery.map((s) => ({ x: s.x, y: s.y, pngBase64: s.png.toString('base64'), topPngBase64: s.top ? s.top.toString('base64') : null }))
    }
    if (people.treeEntry) return { status: 'ok', map: withTree(o.rom, map, whiteZone(zone), await loadSave(), people.treeEntry) }
    if (people.carEntry) return { status: 'ok', map: withPassengers(o.rom, map, await loadSave(), people.carEntry) }
    return { status: 'ok', map: people.hollowEntry ? withHollow(o.rom, map, await loadSave(), people.hollowEntry) : map }
  } catch (e) {
    console.error(`Unys, zone ${group}-${index} :`, e)
    return { status: 'error', message: tr("Carte d'Unys illisible : réimporte ta ROM Blanc 2.", 'Could not read this Unova map: re-import your White 2 ROM.') }
  }
}

export interface UnysNewGame {
  location: SaveLocation
  rivalName: string
  money: number
  flags: number[] // habitants absents au départ
  vars: Record<number, number>
}

/** Début d'une nouvelle partie : la chambre, l'argent et le nom proposé pour le rival. */
export const unysNewGame = (): Promise<UnysNewGame | null> =>
  read('début de partie', (rom) => {
    const s = readGen5Start(rom)
    return { location: { ...sinnohMapId(s.zone), x: s.x, y: s.y }, rivalName: s.rivalName, money: s.money, flags: s.flags.map(unysFlag), vars: { ...Object.fromEntries(s.vars.map(([k, v]) => [unysVar(k), v])), [UNYS_RESERVED]: unysOpening(rom) } }
  })

/** Case d'un point de retour, dans son Centre. */
const spotOf = (rom: NdsRom, rank: number): SaveLocation | null => {
  const s = readGen5Respawns(rom)[rank - 1]
  return s ? { ...sinnohMapId(s.zone), x: s.x, y: s.y } : null
}

/** Retour après une défaite : le dernier Centre visité, sinon celui que la ROM donne au départ. */
export const unysRespawn = (save: SaveData): Promise<SaveLocation | null> =>
  read('point de retour', (rom) => save.sinnohRespawn ?? spotOf(rom, readGen5Start(rom).respawn))

/** Le joueur se trouve dans un Centre où l'on revient après une défaite : retenu. Vrai si la partie a changé. */
export async function unysVisit(save: SaveData, group: number, index: number): Promise<boolean> {
  const zone = sinnohZone(group, index)
  const spot = await read('point de retour', (rom) => {
    const rank = readGen5Respawns(rom).findIndex((r) => r.returnHere && r.zone === zone) + 1
    return rank ? spotOf(rom, rank) : null
  })
  const marked = (await read('lieu visité', (rom) => unysMarkArrival(rom, zone, save.story.flags))) === true
  if (!spot || (save.sinnohRespawn?.group === spot.group && save.sinnohRespawn.index === spot.index)) return marked
  save.sinnohRespawn = spot
  return true
}

const NONE: SinnohPlaces = { labels: {}, zones: {} }
let places: (SinnohPlaces & { sha1: string }) | null = null

export async function unysPlaces(): Promise<SinnohPlaces> {
  const sha1 = (await open())?.sha1
  if (!sha1) return NONE
  if (places?.sha1 !== sha1) {
    const got = await read('noms de lieux', (rom) => {
      const names = readGen5Places(rom)
      const out: SinnohPlaces = { labels: {}, zones: {} }
      for (const z of unysZones(rom)) {
        const { group, index } = sinnohMapId(z.id)
        if (names[z.place]) out.labels[`${group}-${index}`] = names[z.place]
        out.zones[`${group}-${index}`] = z.place
        if (z.id !== COCOON_GYM) continue
        for (const f of extraFloors) { // ses étages portent le même nom
          const at = sinnohMapId(f)
          if (names[z.place]) out.labels[`${at.group}-${at.index}`] = names[z.place]
          out.zones[`${at.group}-${at.index}`] = z.place
        }
      }
      return out
    })
    if (!got) return NONE
    places = { ...got, sha1 }
  }
  return places
}
