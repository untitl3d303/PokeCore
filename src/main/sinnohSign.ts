// Panneaux de Sinnoh demandés par la fenêtre : nom de lieu à l'entrée d'une zone, cadre d'un panneau lu.
import type { SignBoard } from '@shared/signBoard'
import { sinnohZone } from '@shared/sinnoh'
import { readEvents } from './nds/gen4/gen4Events'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { gen4PlaceSign, gen4SignBoard } from './nds/gen4/gen4Signpost'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'

const platinumOnly = async () => (isSinnoh() && !isJohto() ? platinumRom() : null)

/** null : pas de panneau pour cette zone (l'écran garde alors son cadre). */
export async function sinnohPlaceSign(group: number, index: number, name: string): Promise<string | null> {
  const rom = await platinumOnly()
  if (!rom) return null
  try {
    const sign = gen4PlaceSign(rom, readZoneHeaders(rom)[sinnohZone(group, index)]?.label ?? 0, name.slice(0, 22))
    return sign && pngUrl(sign)
  } catch (e) {
    console.error('panneau de lieu de Sinnoh :', e)
    return null
  }
}

/** `icon` à 0 : le numéro du dessin est porté par le panneau auquel on parle (`local`). */
export async function sinnohSignBoard(group: number, index: number, type: number, icon: number, local: number): Promise<SignBoard | null> {
  const rom = await platinumOnly()
  if (!rom || ![group, index, type, icon, local].every(Number.isInteger)) return null
  try {
    const zone = readZoneHeaders(rom)[sinnohZone(group, index)]
    if (!zone) return null
    const own = icon || (readEvents(rom, zone.events).people.find((p) => p.id === local)?.data[0] ?? 0)
    return gen4SignBoard(rom, type, own)
  } catch (e) {
    console.error('panneau de Sinnoh :', e)
    return null
  }
}
