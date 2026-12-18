import { EM_SPECIAL_ONLY } from './specialMap'

// Specials qui lisent l'état du jeu, exécutés dans la ROM par le processus principal (src/main/romStateSpecials.ts).
export const EM_FOUND_BLACK_GLASSES = EM_SPECIAL_ONLY + 318 // Route 116 : VAR_RESULT = lunettes noires ramassées
export const EM_RUSTURF_TUNNEL_STATE = EM_SPECIAL_ONLY + 300 // après Éclate-Roc : rocher du Tunnel Mérazon -> état de la scène
export const EM_MIRAGE_VISIBILITY = EM_SPECIAL_ONLY + 412 // SetMirageTowerVisibility : la Tour Mirage apparaît (drapeau posé) ou non, au hasard à chaque arrivée
export const STATE_SPECIALS = [EM_FOUND_BLACK_GLASSES, EM_RUSTURF_TUNNEL_STATE, EM_MIRAGE_VISIBILITY]

// Réponse d'un special d'état : résultat, variables changées, drapeaux posés / retirés (specials qui écrivent des drapeaux).
export interface StateSpecialReply {
  result: number
  vars: Record<number, number>
  flags?: { set: number[]; clear: number[] }
}

// État envoyé par la carte : drapeaux posés, variables de l'histoire, carte du joueur.
export interface StoryStateIn {
  flags: number[]
  vars: Record<number, number>
  group: number
  map: number
}

// RockSmashWildEncounter (Émeraude 175) : rencontre sauvage derrière un rocher cassé (table « Éclate-Roc » de la carte).
export const ROCK_SMASH_WILD = 171
