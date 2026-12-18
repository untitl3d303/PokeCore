// Specials qui lisent ou changent un monstre de l'équipe : Notateur (surnom, dresseur d'origine), ruban d'effort,
// Fan Club de Poivressel (bonheur, qualités de concours : seuils exécutés dans la ROM), espèce d'une place de l'équipe.
import {
  BUFFER_MON_NICKNAME,
  EM_LEAD_CONTEST,
  EM_LEAD_EVS_MAXED,
  EM_LEAD_FRIENDSHIP,
  EM_LEAD_NICKNAMED,
  EM_GRASS_IN_PARTY,
  EM_OT_NAME_NOT_PLAYER,
  EM_PARTY_MON_SPECIES,
  GIVE_LEAD_EFFORT_RIBBON,
  LEAD_HAS_EFFORT_RIBBON,
  leadIndex,
  MON_OTID_NOT_PLAYERS,
  PARTY_SPECIALS
} from '@shared/partySpecials'
import { internalOf } from '@shared/dexOrder'
import type { SpecialResult } from '@shared/daycare'
import type { SaveData, StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import { INTERNAL_COUNT } from './gbaDexOrder'
import { loadGameNames, speciesName } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { leadMonSpecial } from './romLeadMon'

const VAR_RESULT = 0x800d
const SPECIES_EGG = INTERNAL_COUNT // l'oeuf suit la dernière espèce interne

// Dresseur d'origine : vide = monstre donné avant que le nom soit connu, compté comme celui du joueur.
function fromOtherTrainer(m: StoredMon, save: SaveData): boolean {
  return m.tradedIn === true || (m.originTrainer !== '' && m.originTrainer !== save.trainerName)
}

// Valeur lue par la fonction de la ROM. Qualités de concours : pas encore de Pokéblocs (B7), donc 0 comme un monstre jamais nourri.
function leadValue(id: number, m: StoredMon): number {
  if (id === EM_LEAD_FRIENDSHIP) return Math.max(0, Math.min(255, m.friendship ?? 70))
  if (id === EM_LEAD_EVS_MAXED) return Object.values(m.evs).reduce((a, b) => a + b, 0)
  return 0
}

export async function partySpecial(id: number, v8004: number): Promise<SpecialResult | null> {
  if (!PARTY_SPECIALS.includes(id)) return null
  const save = await loadSave()
  const lead = save.party[leadIndex(save.party)]
  const slot = save.party[v8004]
  const names = await loadGameNames()
  const nameOf = (m: StoredMon): string => m.nickname || speciesName(names, m.species) || m.species
  if (id === LEAD_HAS_EFFORT_RIBBON) return { result: lead?.ribbons?.includes('effort') ? 1 : 0 }
  if (id === GIVE_LEAD_EFFORT_RIBBON) {
    if (lead && !lead.ribbons?.includes('effort')) {
      lead.ribbons = [...(lead.ribbons ?? []), 'effort']
      await writeSave(save)
    }
    return { result: 0 }
  }
  if (id === EM_LEAD_NICKNAMED) return { result: lead?.nickname && lead.nickname !== speciesName(names, lead.species) ? 1 : 0 }
  if (id === EM_LEAD_EVS_MAXED || id === EM_LEAD_FRIENDSHIP || EM_LEAD_CONTEST.includes(id)) {
    return { result: lead ? ((await leadMonSpecial(id, leadValue(id, lead))) ?? 0) : 0 }
  }
  if (id === EM_GRASS_IN_PARTY) {
    const grass = save.party.some((m) => m.egg === undefined && gameDex.species.get(m.species).types.includes('Grass')) ? 1 : 0
    return { result: grass, vars: { [VAR_RESULT]: grass } } // special (pas specialvar) : la ROM écrit VAR_RESULT elle-même
  }
  if (!slot) return { result: 0 }
  switch (id) {
    case BUFFER_MON_NICKNAME:
      return { result: 0, str: { 0: nameOf(slot) } }
    case MON_OTID_NOT_PLAYERS: {
      const v = fromOtherTrainer(slot, save) ? 1 : 0
      return { result: v, vars: { [VAR_RESULT]: v } } // special (pas specialvar) : la ROM écrit VAR_RESULT elle-même
    }
    case EM_OT_NAME_NOT_PLAYER:
      return { result: fromOtherTrainer(slot, save) ? 1 : 0 }
    case EM_PARTY_MON_SPECIES:
      return { result: slot.egg !== undefined ? SPECIES_EGG : internalOf(names?.dexOrder, gameDex.species.get(slot.species).num) }
  }
  return null
}
