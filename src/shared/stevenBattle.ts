// Combat multi du Centre spatial d'Algatia (Émeraude) : le joueur choisit 3 monstres et combat avec Pierre contre Max et Kelvin.
// Specials : ChooseHalfPartyForBattle (choix), ReducePlayerPartyToSelectedMons (sans effet : le choix est gardé par le processus
// principal), DoSpecialTrainerBattle (VAR_0x8004 = 8), SetCB2WhiteOut (défaite : retour au Centre).
import { EM_SPECIAL_ONLY, specialFromEmerald } from './specialMap'

export const EM_CHOOSE_HALF = specialFromEmerald(42) // ChooseHalfPartyForBattle (numéro Rouge Feu : 41)
export const EM_REDUCE_PARTY = EM_SPECIAL_ONLY + 251 // ReducePlayerPartyToSelectedMons
export const SPECIAL_WHITE_OUT = specialFromEmerald(203) // SetCB2WhiteOut (numéro Rouge Feu : 200)
export const SPECIAL_BATTLE_STEVEN = 8 // DoSpecialTrainerBattle : combat avec Pierre
export const STEVEN_SPECIALS = [EM_CHOOSE_HALF, EM_REDUCE_PARTY, SPECIAL_WHITE_OUT]
export const STEVEN_PARTY = 3 // monstres choisis (MULTI_PARTY_SIZE)
// numéros des dresseurs adverses dans la table des dresseurs de la ROM (Max, Kelvin)
export const STEVEN_FOE_A = 734
export const STEVEN_FOE_B = 514
