// Météo de HeartGold : images de sa ROM et conditions que le jeu applique en arrivant sur une carte.
import { JOHTO_RAIN_SE } from '../../../shared/johtoSongs'
import { JOHTO_DIAMOND_DUST } from '../../../shared/johtoWeather'
import { sinnohFlag } from '../../../shared/sinnohFlags'
import { WEATHER, type WeatherData } from '../../../shared/weather'
import type { NdsRom } from '../ndsRom'
import { gen4Fog, readGen4Weather, weatherArc, weatherPoses } from '../gen4/gen4Weather'

// [découpage, pixels, palette], relevés dans les listes d'images de la météo de la ROM
const SNOW = [19, 20, 21] // neige et blizzard : ce seul jeu d'images
const DUST = [23, 24, 25]

/** `art` = ROM passée par hgssArt (celle que le jeu ouvre) : images aux numéros de Platine. */
export function readHgssWeather(art: NdsRom): { data: WeatherData; fog: string } {
  const data = readGen4Weather(art)
  const a = weatherArc(art)
  const snow = data.effects[WEATHER.snow]
  snow.sky = { drops: { images: weatherPoses(a, SNOW), count: 60, vx: -0.3, vy: 0.9, sway: 8 } }
  // éclats immobiles qui s'allument 14 à 32 images puis renaissent ailleurs
  // images 0 à 19 (les 4 premières plus souvent, comme le jeu) ; les dernières ne sont pas des éclats
  const all = weatherPoses(a, DUST).slice(0, 20)
  const often = all.slice(0, 4)
  data.effects[JOHTO_DIAMOND_DUST] = { gammaTarget: 0, stepDelay: 20, sky: { drops: { images: [...often, ...often, ...often, ...all], count: 48, vx: 0, vy: 0, sway: 0, twinkle: [14, 32] } } }
  data.effects[WEATHER.rain].loopSe = JOHTO_RAIN_SE
  return { data, fog: gen4Fog(art) }
}

// jours de poussière de diamant : [mois, jour]
const DUST_DAYS = [[1, 1], [1, 31], [2, 1], [2, 29], [3, 15], [10, 10], [12, 3], [12, 31]]
const SUMMIT = 'D41R0108' // sommet du Mont Argenté (nom interne de la zone)
const LAKE = 'T29' // Lac Colère
const HIDEOUT_CLEARED = 0xca // drapeau « repaire Rocket d'Acajou vidé »
const WEDNESDAY = 3

/** Météo réelle en arrivant sur une zone : `base` = celle de l'en-tête, en numéro du moteur. */
export function johtoLoadWeather(zone: string, base: number | undefined, flags: readonly number[], now: Date): number | undefined {
  // Lac Colère le mercredi, repaire vidé : le niveau de l'eau baisse et la pluie cesse
  if (zone === LAKE && now.getDay() === WEDNESDAY && flags.includes(sinnohFlag(HIDEOUT_CLEARED))) return WEATHER.none
  if (zone === SUMMIT && DUST_DAYS.some(([m, d]) => now.getMonth() + 1 === m && now.getDate() === d)) return JOHTO_DIAMOND_DUST
  return base
}
