// Météo de combat d'Unys : contrairement à la 4e génération, la neige fine ne donne pas la grêle, seuls le blizzard et
// les flocons en tourbillon la donnent. Numéros du moteur (shared/weather), posés par main/nds/gen5/gen5Weather.
import { WEATHER } from './weather'

/** Seconde tempête de sable du jeu (avec un voile de grains) : numéro libre du moteur. */
export const UNYS_SAND_VEIL = 18

/** Météo posée pour tout le combat ; null = aucune. */
export function unysBattleWeather(w: number): 'raindance' | 'sandstorm' | 'hail' | null {
  if (w === WEATHER.rain || w === WEATHER.downpour || w === WEATHER.thunderstorm) return 'raindance'
  if (w === WEATHER.sandstorm || w === UNYS_SAND_VEIL) return 'sandstorm'
  return w === WEATHER.blizzard ? 'hail' : null
}
