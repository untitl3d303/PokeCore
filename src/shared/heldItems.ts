// Objets tenus : numéro d'objet de la ROM FR -> identifiant du simulateur (Showdown gen 3).
// Les numéros sont ceux de names.json (l'ordre interne de la 3e génération : 133 Baie Ceriz ... 175 Baie Enigma,
// 179 Poudreclaire ... 225 Baton) ; les noms français correspondent un à un aux objets anglais.
import { Dex } from '@pkmn/dex'
import { isMegaItem, MEGA_ITEM_BASE } from './mega'
import { isDsItem, itemToDs } from './sinnohItems'
import { isUnysItem, itemToUnys } from './unysItems'

const BERRIES = [
  'cheri', 'chesto', 'pecha', 'rawst', 'aspear', 'leppa', 'oran', 'persim', 'lum', 'sitrus', 'figy', 'wiki', 'mago', 'aguav', 'iapapa'
] // 133 à 147
const LATE_BERRIES: Record<number, string> = { 168: 'liechi', 169: 'ganlon', 170: 'salac', 171: 'petaya', 172: 'apicot', 173: 'lansat', 174: 'starf', 175: 'enigma' }

const FIXED: Record<number, string> = {
  179: 'brightpowder', 180: 'whiteherb', 183: 'quickclaw', 185: 'mentalherb', 186: 'choiceband', 187: 'kingsrock',
  188: 'silverpowder', 191: 'souldew', 192: 'deepseatooth', 193: 'deepseascale', 196: 'focusband', 198: 'scopelens',
  199: 'metalcoat', 200: 'leftovers', 202: 'lightball', 203: 'softsand', 204: 'hardstone', 205: 'miracleseed',
  206: 'blackglasses', 207: 'blackbelt', 208: 'magnet', 209: 'mysticwater', 210: 'sharpbeak', 211: 'poisonbarb',
  212: 'nevermeltice', 213: 'spelltag', 214: 'twistedspoon', 215: 'charcoal', 216: 'dragonfang', 217: 'silkscarf',
  222: 'luckypunch', 223: 'metalpowder', 224: 'thickclub', 225: 'stick'
}

// Objets propres à Platine : le simulateur numérote ceux-là comme la console DS.
const dsHeld = (n: number): string => Dex.items.all().find((i) => i.num === itemToDs(n))?.id ?? ''

export function showdownItem(key: string | undefined): string {
  if (!key) return ''
  const m = /^item:(\d+)$/.exec(key)
  if (!m) return key
  const n = Number(m[1])
  // Méga-Gemmes : le simulateur numérote comme Ultra-Soleil (le bracelet ne se tient pas)
  if (isMegaItem(n)) return Dex.items.all().find((i) => i.num === n - MEGA_ITEM_BASE && i.megaStone)?.id ?? ''
  if (isDsItem(n)) return dsHeld(n)
  if (isUnysItem(n)) return Dex.items.all().find((i) => i.num === itemToUnys(n))?.id ?? '' // le simulateur numérote comme la ROM
  if (n >= 133 && n < 133 + BERRIES.length) return `${BERRIES[n - 133]}berry`
  if (LATE_BERRIES[n]) return `${LATE_BERRIES[n]}berry`
  return FIXED[n] ?? ''
}
