// Régions DS (Johto, et Platine par sinnohSign) : panneau d'entrée de zone dessiné avec le décor et la police de la ROM.
import { sinnohZone } from '@shared/sinnoh'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { hgssPlaceSign } from './nds/hgss/hgssPlaceSign'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { sinnohPlaceSign } from './sinnohSign'

/** null : autre région, ou zone sans panneau (l'écran garde alors son cadre). */
export async function johtoPlaceSign(group: number, index: number, name: string): Promise<string | null> {
  if (!Number.isInteger(group) || !Number.isInteger(index) || typeof name !== 'string') return null
  if (!isJohto()) return sinnohPlaceSign(group, index, name)
  const rom = await platinumRom()
  if (!rom) return null
  try {
    const sign = hgssPlaceSign(rom, sinnohZone(group, index), name.slice(0, 22))
    return sign && pngUrl(sign)
  } catch (e) {
    console.error('panneau de lieu de Johto :', e)
    return null
  }
}
