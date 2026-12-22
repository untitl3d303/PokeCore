// Marchand d'oubli (Nénucrique, Émeraude) : choix de l'attaque à faire oublier, tampon des noms, oubli, compte des attaques,
// et garde-fou de Surf (le dernier monstre qui connaît Surf ne peut pas l'oublier). Le script (ROM) choisit le monstre
// (ChoosePartyMon) et pose les messages ; ces specials lisent / changent l'équipe (processus principal, main/moveDeleter.ts).
import { specialFromEmerald } from './specialMap'

export const DELETER_CHOOSE = specialFromEmerald(223) // MoveDeleterChooseMoveToForget : VAR_0x8005 = attaque choisie (4 = annulé)
export const KANTO_DELETER_CHOOSE = 220 // SelectMoveDeleterMove (Rouge Feu) : même effet
export const DELETER_FORGET = specialFromEmerald(224) // MoveDeleterForgetMove : retire l'attaque, les suivantes remontent
export const DELETER_BUFFER = specialFromEmerald(225) // BufferMoveDeleterNicknameAndMove : {STR_VAR_1} = surnom, {STR_VAR_2} = attaque
export const DELETER_COUNT = specialFromEmerald(226) // GetNumMovesSelectedMonHas : VAR_RESULT
export const DELETER_LAST_SURF = specialFromEmerald(521) // IsLastMonThatKnowsSurf : VAR_RESULT = 1 si c'est la dernière Surf de l'équipe
export const DELETER_SPECIALS = [DELETER_CHOOSE, DELETER_FORGET, DELETER_BUFFER, DELETER_COUNT, DELETER_LAST_SURF]
export const MAX_MON_MOVES = 4

// Surf ne s'oublie pas si aucun autre monstre de l'équipe ne le connaît (la ROM compte les autres, oeufs compris).
export function isLastSurf(party: readonly { moves: readonly string[] }[], slot: number, move: number): boolean {
  if (party[slot]?.moves[move] !== 'surf') return false
  return !party.some((m, i) => i !== slot && m.moves.includes('surf'))
}
