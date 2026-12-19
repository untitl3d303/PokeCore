// Specials du mixeur à baies du hall des concours de Nénucrique (Émeraude) : numéros de gSpecials vérifiés sur la ROM par romBlender.test.ts.
import { EM_SPECIAL_ONLY } from './specialMap'

export const EM_FIRST_FREE_BLOCK = EM_SPECIAL_ONLY + 163 // GetFirstFreePokeblockSlot : numéro de la 1re case libre du Coffret, 65535 = plein
export const EM_DO_BERRY_BLENDING = EM_SPECIAL_ONLY + 164 // DoBerryBlending : écran du mixeur, VAR_0x8004 = nombre d'adversaires
export const EM_BLENDER_RECORDS = EM_SPECIAL_ONLY + 262 // ShowBerryBlenderRecordWindow : tableau des records de vitesse (message ; la fenêtre se ferme avec la touche)
export const EM_REMOVE_RECORDS_WINDOW = EM_SPECIAL_ONLY + 524 // RemoveRecordsWindow : rien à fermer ici
export const BLENDER_SPECIALS = [EM_FIRST_FREE_BLOCK, EM_DO_BERRY_BLENDING]
export const BLENDER_RECORD_SPECIALS = [EM_BLENDER_RECORDS, EM_REMOVE_RECORDS_WINDOW]
// Drapeau « le Maître du mixeur est parti » : posé = un simple monsieur joue à sa place (la fonction du jeu le lit ; vérifié par romBlender.test.ts)
export const FLAG_BLEND_MASTER_GONE = 0x340
