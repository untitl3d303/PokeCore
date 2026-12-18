// Specials qui lisent ou changent un monstre de l'équipe (numéros Rouge Feu, ou EM_SPECIAL_ONLY + numéro Émeraude).
// Traités par le processus principal (src/main/partySpecials.ts) ; ceux qui jugent le monstre de tête tournent dans la ROM.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

export const BUFFER_MON_NICKNAME = 124 // BufferMonNickname : surnom du monstre VAR_0x8004 -> {STR_VAR_1}
export const MON_OTID_NOT_PLAYERS = 125 // IsMonOTIDNotPlayers : VAR_RESULT = 1 s'il vient d'un autre dresseur
export const LEAD_HAS_EFFORT_RIBBON = 292 // LeadMonHasEffortRibbon
export const GIVE_LEAD_EFFORT_RIBBON = 293 // GiveLeadMonEffortRibbon
export const EM_LEAD_NICKNAMED = em(72) // IsLeadMonNicknamedOrNotEnglish (reporter du Fan Club)
export const EM_NAME_RATER_SHOW = em(126) // TryPutNameRaterShowOnTheAir : 1 si le Notateur a changé le surnom
export const EM_LEAD_FRIENDSHIP = em(233) // GetLeadMonFriendshipScore : cran de bonheur 0-6 (Grelot Zen)
export const EM_LEAD_CONTEST = [em(268), em(269), em(270), em(271), em(272)] // CheckLeadMonCool/Beauty/Cute/Smart/Tough (foulards)
export const EM_LEAD_EVS_MAXED = em(296) // Special_AreLeadMonEVsMaxedOut (ruban d'effort)
export const EM_PARTY_MON_SPECIES = em(329) // ScriptGetPartyMonSpecies : espèce (numéro interne) ou oeuf
export const EM_OT_NAME_NOT_PLAYER = em(338) // MonOTNameNotPlayer
export const EM_GRASS_IN_PARTY = em(301) // IsGrassTypeInParty : un monstre Plante (hors oeuf) dans l'équipe ? (Route 123 : CT Giga-Sangsue)

// Exécutés dans la ROM (src/main/romLeadMon.ts) avec la valeur du monstre de tête.
export const ROM_LEAD_SPECIALS = [EM_LEAD_FRIENDSHIP, ...EM_LEAD_CONTEST, EM_LEAD_EVS_MAXED]

export const PARTY_SPECIALS = [
  BUFFER_MON_NICKNAME,
  MON_OTID_NOT_PLAYERS,
  LEAD_HAS_EFFORT_RIBBON,
  GIVE_LEAD_EFFORT_RIBBON,
  EM_LEAD_NICKNAMED,
  EM_PARTY_MON_SPECIES,
  EM_OT_NAME_NOT_PLAYER,
  EM_GRASS_IN_PARTY,
  ...ROM_LEAD_SPECIALS
]

// Place du monstre de tête (GetLeadMonIndex) : 1er qui n'est pas un oeuf, sinon 0.
export function leadIndex(party: readonly { egg?: number }[]): number {
  const i = party.findIndex((m) => m.egg === undefined)
  return i < 0 ? 0 : i
}
