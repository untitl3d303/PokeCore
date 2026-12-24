// Météo de Johto : ce que HeartGold ajoute à la météo du moteur (shared/weather).
import { WEATHER } from './weather'

/** Poussière de diamant (sommet du Mont Argenté, certains jours) ; numéro libre du moteur. */
export const JOHTO_DIAMOND_DUST = 17

/** Météo de combat que le terrain donne en 4e génération (la poussière de diamant n'en donne aucune). */
export function dsBattleWeather(w: number): 'raindance' | 'hail' | 'sandstorm' | 'fog' | null {
  if (w === WEATHER.rain || w === WEATHER.downpour || w === WEATHER.thunderstorm) return 'raindance'
  if (w === WEATHER.snow || w === WEATHER.blizzard) return 'hail'
  if (w === WEATHER.sandstorm) return 'sandstorm'
  return w === WEATHER.fogHorizontal ? 'fog' : null
}
