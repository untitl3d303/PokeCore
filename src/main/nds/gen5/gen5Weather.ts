// Météo d'Unys : numéro de l'en-tête de zone, remplacé pour 24 zones par le calendrier de la ROM (un numéro par jour de
// l'année), puis images des particules et des voiles de l'archive météo, au format que le moteur dessine déjà.
import type { DsSky } from '../../../shared/dsSky'
import { JOHTO_DIAMOND_DUST } from '../../../shared/johtoWeather'
import { UNYS_SAND_VEIL } from '../../../shared/unysWeather'
import { WEATHER, type WeatherData, type WeatherPayload } from '../../../shared/weather'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { unpacked, type NdsRom } from '../ndsRom'
import { readNcer } from '../gen4/gen4Gfx'
import { canvas, cellImage, palette, pngUrl, type Img } from '../gen4/gen4UiGfx'
import { whiteZone } from './gen5Version'
import { readGen5Zones } from './gen5Zones'

const CALENDAR = 'a/0/9/6' // fichier 0 : les jours ; fichier 1 : nombre puis (zone, position)
const PARTICLES = 'a/0/5/5'
const YEAR = 366
const MONTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] // février a toujours 29 cases

const calendars = new WeakMap<NdsRom, Map<number, Uint8Array>>()
const zoneWeathers = new WeakMap<NdsRom, number[]>()

/** Zone -> une météo (numéro de la ROM) par jour d'une année de 366 jours. */
export function readGen5Calendar(rom: NdsRom): Map<number, Uint8Array> {
  const known = calendars.get(rom)
  if (known) return known
  const [days, index] = rom.narc(CALENDAR)
  const count = index?.readUInt16LE(0) ?? 0
  if (!count || index.length < 2 + count * 4 || days.length < count * YEAR) throw new Error('calendrier météo illisible')
  const out = new Map(Array.from({ length: count }, (_, i) => {
    const at = index.readUInt16LE(4 + i * 4)
    return [index.readUInt16LE(2 + i * 4), days.subarray(at, at + YEAR)] as const
  }))
  calendars.set(rom, out)
  return out
}

export const calendarDay = (date: Date): number => MONTHS.slice(0, date.getMonth()).reduce((a, b) => a + b, date.getDate() - 1)

/** Numéro de météo du jeu pour cette zone à cette date (la saison d'Unys suit toujours le mois réel). */
export function unysRomWeather(rom: NdsRom, zone: number, date: Date): number {
  const id = whiteZone(zone)
  let header = zoneWeathers.get(rom)
  if (!header) zoneWeathers.set(rom, (header = readGen5Zones(rom).map((z) => z.weather)))
  return readGen5Calendar(rom).get(id)?.[calendarDay(date)] ?? header[id] ?? 0
}

// Numéro du jeu -> numéro du moteur. Absents : 0 beau temps ; 9 à 11, 13 et 14 (teintes du Heylink), que le moteur ne
// sait pas montrer : aucune météo.
const ENGINE: Record<number, number> = {
  1: WEATHER.snow, // flocons qui se balancent
  2: WEATHER.rain,
  3: WEATHER.sandstorm,
  4: WEATHER.blizzard,
  5: WEATHER.blizzard, // flocons en tourbillon : grêle en combat comme le blizzard, dessinés comme lui
  6: WEATHER.thunderstorm,
  7: WEATHER.downpour,
  8: JOHTO_DIAMOND_DUST,
  12: UNYS_SAND_VEIL
}

export const unysWeather = (rom: NdsRom, zone: number, date: Date): number => ENGINE[unysRomWeather(rom, zone, date)] ?? WEATHER.none

// Particules : [images (cellules), pixels, palette] ; voiles : fichier de texture.
const SAND = [33, 34, 35]
const RAIN = [12, 13, 14]
const THUNDER = [16, 17, 14]
const SNOW = [22, 23, 24]
const BLIZZARD = [30, 31, 24]
const SPECKS = [26, 27, 28]
export const SAND_VEIL = 43 // voile de la seconde tempête de sable (météo 12), la première n'en a pas
const BLIZZARD_VEIL = 42
const THUNDER_VEIL = 41

export function weatherCells(rom: NdsRom, [cell, chr, pal]: number[] = SAND): Img[] {
  const files = rom.narc(PARTICLES)
  const file = (i: number): Buffer => unpacked(files[i])
  return Array.from({ length: readNcer(file(cell)).cells.length }, (_, i) => cellImage(file(cell), file(chr), palette(file(pal)), i))
}

/** Texture d'un voile, répétée sur un écran de 256 x 192. */
export function weatherVeil(rom: NdsRom, index: number): Img {
  const b = unpacked(rom.narc(PARTICLES)[index])
  const at = g3dBlocks(b).get('TEX0')
  const tex = at === undefined ? null : parseTex0(b, at)
  // le jeu impose ses réglages de texture (transparence de la couleur 0), pas ceux écrits dans le fichier
  if (tex?.textures[0]) tex.textures[0].color0Clear = true
  const rgba = tex?.decode(0, 0)
  if (!tex || !rgba) throw new Error('voile météo illisible')
  const { w, h } = tex.textures[0]
  const out = canvas(256, 192)
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 256; x++) {
      const from = ((y % h) * w + (x % w)) * 4
      out.rgba.set(rgba.subarray(from, from + 4), (y * 256 + x) * 4)
    }
  return out
}

/** Effets du moteur pour les météos d'Unys (vitesses en pixels par image de jeu : le vent du jeu pousse vers la droite). */
export function gen5WeatherData(rom: NdsRom): WeatherData {
  // `drop` : dernières images laissées de côté (éclaboussure, grain géant tiré une fois sur mille)
  const images = (set: number[], drop = 0): string[] => weatherCells(rom, set).map(pngUrl).slice(0, drop ? -drop : undefined)
  const veil = (i: number, vx: number, vy: number, alpha: number): DsSky['layer'] => ({ png: pngUrl(weatherVeil(rom, i)), vx, vy, alpha })
  const sky = (s: DsSky): WeatherData['effects'][number] => ({ gammaTarget: 0, stepDelay: 20, sky: s })
  const thunder = { images: images(THUNDER), count: 40, vx: 7, vy: 9, sway: 0 }
  const grains = { images: images(SAND, 1), count: 50, vx: 7, vy: 3, sway: 2 }
  return {
    palTypes: [],
    gamma: [],
    altGamma: [],
    coordWeather: {},
    effects: {
      [WEATHER.rain]: sky({ drops: { images: images(RAIN, 1), count: 40, vx: 4, vy: 10, sway: 0 } }),
      [WEATHER.downpour]: sky({ drops: { ...thunder, count: 60 } }),
      [WEATHER.thunderstorm]: sky({ drops: thunder, layer: veil(THUNDER_VEIL, 6, 6, 0.6), flash: true }),
      [WEATHER.snow]: sky({ drops: { images: images(SNOW), count: 50, vx: 0, vy: 0.8, sway: 8 } }),
      [WEATHER.blizzard]: sky({ drops: { images: images(BLIZZARD), count: 80, vx: 5, vy: 2, sway: 3 }, layer: veil(BLIZZARD_VEIL, 6, 3, 0.55) }),
      [WEATHER.sandstorm]: sky({ drops: grains }),
      [UNYS_SAND_VEIL]: sky({ drops: grains, layer: veil(SAND_VEIL, 6, 6, 1) }),
      [JOHTO_DIAMOND_DUST]: sky({ drops: { images: images(SPECKS), count: 30, vx: 0, vy: 0.2, sway: 3, twinkle: [30, 90] } })
    }
  }
}

export const gen5WeatherPayload = (rom: NdsRom): WeatherPayload => ({ data: gen5WeatherData(rom), fog: null })
