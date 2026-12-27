// Lumière et brouillard d'une zone d'Unys pour la vue en 3D (shared/ds3d/fieldLight). Le fichier de lumières vient du décor
// de la zone ; le brouillard d'une table des zones (dernier fichier de l'archive) ; les heures qui séparent les périodes
// du jour, saison par saison, sont dans le code du jeu, trouvées par leur forme.
import type { FieldAir } from '../../../shared/ds3d/fieldLight'
import type { UnysSeason } from '../../../shared/unysSeason'
import { readArm9 } from '../ndsIcons'
import type { NdsRom } from '../ndsRom'
import { areaForSeason, readGen5Areas } from './gen5Areas'
import { FROZEN, frozenArea, whiteArea, whiteZone } from './gen5Version'
import { unysRomWeather } from './gen5Weather'
import { readGen5Zones } from './gen5Zones'

const LIGHTS = 'a/0/6/0'
const WEATHER_LIGHTS = 'a/0/6/1' // lumières que certaines météos imposent au décor
const WEATHERS = 15
const FOGS = 'a/0/8/0'
const EDGES = 'a/0/1/5' // huit couleurs de contour par fichier
const ACTORS = 'a/1/7/3' // matières des personnages : normale (3 x 32 bits) puis quatre couleurs
const NO_EDGES = 255
const ICE_CITY = 120 // Janusia : le jeu ne lit son brouillard que tant qu'elle est gelée
const EDGE_GRAY = 0x4210 // le jeu remplace toujours la dernière couleur

function readEdges(rom: NdsRom, table: number): number[] | null {
  const b = table === NO_EDGES ? undefined : rom.narc(EDGES)[table]
  if (!b || b.length < 16) return null
  return Array.from({ length: 8 }, (_, i) => (i === 7 ? EDGE_GRAY : b.readUInt16LE(i * 2)))
}

function readActorColors(rom: NdsRom, preset: number): number[] | null {
  const b = rom.narc(ACTORS)[preset]
  if (!b || b.length < 36) return null
  return [b.readInt32LE(0), b.readInt32LE(4), b.readInt32LE(8), ...Array.from({ length: 12 }, (_, i) => b.readUInt16LE(12 + i * 2))]
}

/** 4 saisons de 5 octets : quatre heures croissantes (matin, jour, soir, nuit) puis 0 (minuit). */
export function findDayHours(code: Uint8Array): number[][][] {
  const hits: number[][][] = []
  const row = (o: number): boolean => code[o] >= 3 && code[o] < code[o + 1] && code[o + 1] < code[o + 2] && code[o + 2] < code[o + 3] && code[o + 3] <= 23 && code[o + 4] === 0
  for (let o = 0; o + 20 <= code.length; o++)
    if (row(o) && row(o + 5) && row(o + 10) && row(o + 15)) hits.push([0, 5, 10, 15].map((s) => [...code.subarray(o + s, o + s + 5)]))
  return hits
}

const hoursCache = new WeakMap<NdsRom, number[][]>()
export function readDayHours(rom: NdsRom): number[][] {
  let h = hoursCache.get(rom)
  if (!h) {
    const hits = findDayHours(readArm9(rom))
    if (hits.length !== 1) throw new Error(`heures du jour : ${hits.length} tables trouvées`)
    hoursCache.set(rom, (h = hits[0]))
  }
  return h
}

/** Météo -> fichier de `a/0/6/1`, table du code : « aucun » au beau temps, puis dix fichiers, certains partagés. */
export function findWeatherLights(code: Buffer): number[][] {
  const hits: number[][] = []
  for (let o = 0; o + WEATHERS * 4 <= code.length; o += 4) {
    if (code.readUInt32LE(o) !== 0xffff) continue
    const v = Array.from({ length: WEATHERS }, (_, i) => code.readUInt32LE(o + i * 4))
    // neige, blizzard, flocons et poussière de diamant partagent le leur ; les deux tempêtes de sable aussi
    if (v[1] === v[4] && v[1] === v[5] && v[1] === v[8] && v[3] === v[12] && v.slice(1).every((x) => x < 10) && new Set(v.slice(1)).size === 10) hits.push(v)
  }
  return hits
}

const weatherCache = new WeakMap<NdsRom, number[]>()
export function readWeatherLights(rom: NdsRom): number[] {
  let t = weatherCache.get(rom)
  if (!t) {
    const hits = findWeatherLights(Buffer.from(readArm9(rom)))
    if (hits.length !== 1) throw new Error(`lumières de météo : ${hits.length} tables trouvées`)
    weatherCache.set(rom, (t = hits[0]))
  }
  return t
}

export function readZoneFog(rom: NdsRom, zone: number): { offset: number; slope: number } | null {
  const files = rom.narc(FOGS)
  const table = files[files.length - 1]
  for (let i = 0; i + 4 <= table.length; i += 4) {
    if (table.readUInt16LE(i) !== zone) continue
    const fog = files[table.readUInt16LE(i + 2)]
    return fog ? { offset: fog.readUInt32LE(0), slope: fog.readUInt32LE(4) } : null
  }
  return null
}

/**
 * Brouillard en vigueur à la marche. Le réglage « tout, dès la profondeur 0, au pas le plus fin » noierait le héros et le
 * sol : ses deux zones le tiennent éteint tant qu'un mécanisme de la salle ne s'en sert pas.
 */
export function walkFog(rom: NdsRom, zone: number, events: readonly number[]): { offset: number; slope: number } | null {
  if (zone === ICE_CITY && !events.includes(FROZEN)) return null
  const fog = readZoneFog(rom, zone)
  return fog && fog.offset === 0 && fog.slope === 10 ? null : fog
}

export function readGen5FieldAir(rom: NdsRom, zone: number, season: UnysSeason, events: readonly number[], wBuffer: boolean, date = new Date()): FieldAir {
  const id = whiteZone(zone)
  const mine = whiteArea(readGen5Zones(rom), id)!
  const area = readGen5Areas(rom)[areaForSeason(events.includes(FROZEN) ? frozenArea(mine) : mine, season)]
  const set = readWeatherLights(rom)[unysRomWeather(rom, zone, date)] // beau temps : hors de l'archive
  const lights = rom.narc(WEATHER_LIGHTS)[set ?? -1] ?? rom.narc(LIGHTS)[area.lights] ?? []
  return { lights: new Uint8Array(lights), hours: readDayHours(rom)[season], fog: walkFog(rom, id, events), wBuffer, actor: readActorColors(rom, area.peopleColors), edges: readEdges(rom, area.outlineColors) }
}
