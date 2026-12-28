// Images du Vol de Platine et HeartGold, gardées en mémoire (rien sur disque). null : pas de Vol animé.
import type { DsFlightArt } from '@shared/dsFlight'
import { readFlightArt } from './nds/gen4/gen4FlightGfx'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { isSinnoh, sinnohGirl } from './sinnohPlay'

const kept = new WeakMap<NdsRom, Partial<Record<'boy' | 'girl', DsFlightArt>>>()

export async function dsFlightArt(): Promise<DsFlightArt | null> {
  try {
    const rom = isSinnoh() ? await platinumRom() : null
    if (!rom) return null
    const arts = kept.get(rom) ?? {}
    kept.set(rom, arts)
    const who = sinnohGirl() ? 'girl' : 'boy'
    return (arts[who] ??= readFlightArt(rom, who === 'girl'))
  } catch (e) {
    console.error('[vol]', e)
    return null
  }
}
