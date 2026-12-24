// Correspondant d'un appel de Johto : son nom et son portrait, lus dans la ROM HeartGold.
import type { PhoneCaller } from '../shared/johtoPhone'
import { hgssPhone, phonePortrait } from './nds/hgss/hgssPhone'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'

export async function johtoPhoneCaller(who: number): Promise<PhoneCaller | null> {
  const rom = isJohto() ? await platinumRom() : null
  if (!rom) return null
  try {
    const contact = hgssPhone(rom)?.contacts[who]
    return contact ? { name: contact.name, art: phonePortrait(rom, contact) } : null
  } catch (e) {
    console.error('Johto, correspondant illisible :', e)
    return null
  }
}
