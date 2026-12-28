// Météo de Sinnoh : sprites (gouttes, flocons, sable, cendres) et voiles (blizzard, sable, cendres) lus dans l'archive météo
// de la ROM DS. Le rendu (mouvements) est celui de renderer/game/dsSkyFx.
import type { DsSky } from '../../../shared/dsSky'
import { WEATHER, type WeatherData } from '../../../shared/weather'
import { unpacked, type NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { SOUND_PATH } from './gen4Sound'
import { archive, canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from './gen4UiGfx'
import { readNcer } from './gen4Gfx'

export const weatherArc = (rom: NdsRom): Buffer[] => archive(rom, ['weather_sys.narc'], 65, { 6: 'RGCN', 7: 'RLCN', 38: 'RCSN' }).map((b) => unpacked(b))

// Ensembles de sprites : [découpage, pixels, palette] ; voiles : [palette, tuiles, carte].
const RAIN = [5, 6, 7]
const DOWNPOUR = [12, 13, 7]
const FLAKES = [27, 28, 21]
const SNOW = [19, 20, 21]
const ASH = [40, 41, 42]
const HAIL = [23, 24, 25]
const SAND = [33, 34, 35]
const BLIZZARD = [21, 36, 38]
const GRAIN = [37, 36, 38]
const CINDERS = [42, 44, 43]

// images [pose] d'un ensemble ; `drop` poses finales laissées de côté (éclaboussure de la pluie)
export function weatherPoses(a: Buffer[], [cell, chr, pal]: number[], drop = 0): string[] {
  const n = readNcer(a[cell]).cells.length - drop
  return Array.from({ length: n }, (_, i) => pngUrl(cellImage(a[cell], a[chr], palette(a[pal]), i)))
}

export function veil(a: Buffer[], [pal, chr, scr]: number[]): Img {
  return drawScreen(canvas(256, 192), readScreen(a[scr]), { chars: chars(a[chr]), pal: palette(a[pal]) })
}

export function readGen4Weather(rom: NdsRom): WeatherData {
  const a = weatherArc(rom)
  const layer = (set: number[], vx: number, vy: number, alpha: number): DsSky['layer'] => ({ png: pngUrl(veil(a, set)), vx, vy, alpha })
  const sky = (s: DsSky): WeatherData['effects'][number] => ({ gammaTarget: 0, stepDelay: 20, sky: s })
  const rain = { images: weatherPoses(a, RAIN, 1), count: 40, vx: -2, vy: 11, sway: 0 }
  const down = { images: weatherPoses(a, DOWNPOUR), count: 36, vx: -9, vy: 9, sway: 0 }
  const data: WeatherData = {
    palTypes: [],
    gamma: [],
    altGamma: [],
    coordWeather: {},
    effects: {
      [WEATHER.rain]: sky({ drops: rain }),
      [WEATHER.downpour]: sky({ drops: down }),
      [WEATHER.thunderstorm]: sky({ drops: down, flash: true }),
      [WEATHER.snow]: sky({ drops: { images: [...weatherPoses(a, SNOW), ...weatherPoses(a, FLAKES)], count: 60, vx: -0.3, vy: 0.9, sway: 8 } }),
      [WEATHER.blizzard]: sky({ drops: { images: weatherPoses(a, FLAKES), count: 90, vx: -4, vy: 2.5, sway: 3 }, layer: layer(BLIZZARD, -5, 3, 0.55) }),
      [WEATHER.volcanicAsh]: sky({ drops: { images: weatherPoses(a, ASH), count: 50, vx: -0.2, vy: 0.7, sway: 6 }, layer: layer(CINDERS, -0.3, 0.6, 0.8) }),
      [WEATHER.sandstorm]: sky({ drops: { images: weatherPoses(a, SAND, 1), count: 40, vx: -6, vy: 1, sway: 2 }, layer: layer(GRAIN, -7, 1, 0.75) }),
      [WEATHER.hail]: sky({ drops: { images: weatherPoses(a, HAIL), count: 40, vx: -2, vy: 8, sway: 0 } }),
      // brouillard : voile blanc de la ROM, posé comme celui du moteur (transparence sur 16)
      [WEATHER.fogHorizontal]: { gammaTarget: 0, stepDelay: 20, fog: { png: '', w: 256, h: 192, sprites: 1, eva: 5, evb: 11, step: 3, tint: 0x7fff, tintCoef: 3 } }
    }
  }
  rainSounds(rom, data)
  return data
}

/** Bruits de pluie et d'orage de Platine, trouvés par leur nom ; HeartGold (autre banque de sons) garde les siens. */
function rainSounds(rom: NdsRom, data: WeatherData): void {
  let names: string[]
  try {
    if (!rom.files.has(SOUND_PATH)) return
    names = openSdat(rom, SOUND_PATH).names.seq
  } catch (e) {
    console.error('[météo] sons', e)
    return
  }
  const se = (n: string): number => Math.max(0, names.indexOf(`SEQ_SE_DP_${n}`)) // 0 : silence
  data.effects[WEATHER.rain].loopSe = se('T_AME')
  data.effects[WEATHER.downpour].loopSe = se('T_OOAME')
  data.effects[WEATHER.thunderstorm].loopSe = se('T_OOAME')
  data.effects[WEATHER.thunderstorm].sky!.thunder = [se('T_KAMI'), se('T_KAMI2')]
}

/** Voile du brouillard (PNG base64), tel que le rangent les données météo. */
export function gen4Fog(rom: NdsRom): string {
  return pngUrl(veil(weatherArc(rom), [51, 45, 47]))
}
