// Specials de Kanto qui lisent ou changent l'équipe, le dex ou la ROM (src/shared/kantoServices.ts).
// v8004 = place dans l'équipe ou espèce (numéro interne de la ROM), comme dans les scripts.
import {
  DAISY_MASSAGE, FOSSIL_OPEN, KANTO_PARTY_SPECIALS, LEAD_FRIENDSHIP, massagedFriendship, OT_NAME_NOT_PLAYER,
  PARTY_HAS_OWN_SPECIES, PARTY_HAS_SPECIES, PARTY_MON_SPECIES, SET_SEEN_MON
} from '@shared/kantoServices'
import type { SpecialResult } from '@shared/daycare'
import { internalOf, nationalOf } from '@shared/dexOrder'
import type { SaveData, StoredMon } from '@shared/mon'
import { leadIndex } from '@shared/partySpecials'
import { gameDex } from './gameData'
import { INTERNAL_COUNT } from './gbaDexOrder'
import { loadGameNames } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { activeReader } from './romSpecials'
import { fossilPic, leadFriendship, massageDeltas } from './kantoServicesRom'

const START_FRIENDSHIP = 70

export const fromOtherTrainer = (m: StoredMon, save: SaveData): boolean =>
  m.tradedIn === true || (m.originTrainer !== '' && m.originTrainer !== save.trainerName)

export async function kantoPartySpecial(id: number, v8004: number): Promise<SpecialResult | null> {
  if (id === FOSSIL_OPEN) {
    const reader = await activeReader()
    const png = reader ? fossilPic(reader, v8004) : null
    return { result: 0, str: png ? { 0: png } : {} }
  }
  if (!KANTO_PARTY_SPECIALS.includes(id)) return null
  const save = await loadSave()
  const names = await loadGameNames()
  const internal = (m: StoredMon): number => (m.egg !== undefined ? INTERNAL_COUNT : internalOf(names?.dexOrder, gameDex.species.get(m.species).num))
  const slot = save.party[v8004]
  switch (id) {
    case LEAD_FRIENDSHIP: {
      const lead = save.party[leadIndex(save.party)]
      const reader = await activeReader()
      return { result: reader && lead ? (leadFriendship(reader, lead.friendship ?? START_FRIENDSHIP) ?? 0) : 0 }
    }
    case PARTY_MON_SPECIES:
      return { result: slot ? internal(slot) : 0 }
    case OT_NAME_NOT_PLAYER:
      return slot ? { result: fromOtherTrainer(slot, save) ? 1 : 0, str: { 0: slot.originTrainer || save.trainerName } } : { result: 0 }
    case PARTY_HAS_SPECIES:
      return { result: save.party.some((m) => internal(m) === v8004) ? 1 : 0 }
    case PARTY_HAS_OWN_SPECIES:
      return { result: save.party.some((m) => internal(m) === v8004 && !fromOtherTrainer(m, save)) ? 1 : 0 }
    case SET_SEEN_MON: {
      const num = nationalOf(names?.dexOrder, v8004)
      if (num > 0 && !save.dex.seen.includes(num)) {
        save.dex.seen.push(num)
        await writeSave(save)
      }
      return { result: 0 }
    }
    case DAISY_MASSAGE: {
      const reader = await activeReader()
      const deltas = reader ? massageDeltas(reader) : null
      if (slot && slot.egg === undefined && deltas) {
        slot.friendship = massagedFriendship(slot.friendship ?? START_FRIENDSHIP, deltas, slot.heldItem === 'soothebell', slot.ball === 'luxuryball')
        await writeSave(save)
      }
      return { result: 0 }
    }
  }
  return null
}
