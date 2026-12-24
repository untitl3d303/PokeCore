// Lavandia et Route 110 (Émeraude) : numéros des specials (gSpecials Émeraude, noms : data/specials.inc de la décompilation),
// vérifiés FR/USA par la sonde B4a (src/main/romEmerald.test.ts).
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Arène de Voltère : barrières électriques (exécutés dans la ROM sur la grille de la carte, src/main/romMauville.ts)
export const MAUVILLE_GYM_SPECIALS = [em(142), em(143), em(147)] // SetDefaultBarriers, PressSwitch, DeactivatePuzzle
// Arène de Clémenti : portes coulissantes des salles (blocs posés par la ROM comme à Lavandia). EM148 lance l'animation
// (une tâche du jeu) : ici la porte s'ouvre d'un coup, comme EM149.
export const PETALBURG_GYM_SPECIALS = [em(148), em(149)] // SlideOpenRoomDoors, UnlockRoomDoors (VAR_0x8004 = numéro de la salle)
export const GRID_SPECIALS = [...MAUVILLE_GYM_SPECIALS, ...PETALBURG_GYM_SPECIALS]

// Vélos et Piste Cyclable
export const GET_PLAYER_AVATAR_BIKE = 227 // GetPlayerAvatarBike (Émeraude 230) : 0 à pied, 1 Cross, 2 Course
export const EM_SWAP_REGISTERED_BIKE = em(133) // SwapRegisteredBike : objet enregistré Course <-> Cross (Rydel)
export const EM_CYCLING_RECORD = em(228) // GetRecordedCyclingRoadResults : panneau du record (TRUE si record)
export const EM_CYCLING_BEGIN = em(229) // Special_BeginCyclingRoadChallenge : chrono et chocs à zéro
export const EM_CYCLING_FINISH = em(231) // FinishCyclingRoadChallenge : note, textes, nouveau record
export const EM_CYCLING_STATE = em(232) // UpdateCyclingRoadState : défi remis à 0 sauf en venant de l'entrée nord
export const CYCLING_SPECIALS = [GET_PLAYER_AVATAR_BIKE, EM_SWAP_REGISTERED_BIKE, EM_CYCLING_RECORD, EM_CYCLING_BEGIN, EM_CYCLING_FINISH, EM_CYCLING_STATE]

// Vieil homme du Centre de Lavandia : toujours le barde (pas d'échange de sauvegardes entre jeux) ; image lue dans la ROM
export const EM_CURRENT_MAUVILLE_MAN = em(100) // Script_GetCurrentMauvilleMan -> VAR_RESULT = 0 (MAUVILLE_MAN_BARD)
export const EM_BARD_SONG_CHANGED = em(101) // HasBardSongBeenChanged (main/tvSpecials.ts)
export const EM_PLAY_BARD_SONG = em(106) // PlayBardSong : paroles écrites à l'écran, sans voix chantée (renderer tvHost)
export const EM_OLD_MAN_GFX = em(107) // SetMauvilleOldManObjEventGfx : VarSet(VAR_OBJ_GFX_ID_0, barde), exécuté dans la ROM
export const MAUVILLE_MAN_SPECIALS = [EM_CURRENT_MAUVILLE_MAN, EM_BARD_SONG_CHANGED, EM_PLAY_BARD_SONG]
// Autres personnages du vieil homme (branché seulement sur le barde) : jamais atteints tant que EM100 rend 0
export const OTHER_MAUVILLE_MEN = [102, 103, 104, 105, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121].map(em)

// Salle de jeux (machines à sous, roulette) : mini-jeux plus tard (B4c), scripts sans blocage
export const EM_SLOT_MACHINE_ID = em(288) // GetSlotMachineId
export const EM_PLAY_ROULETTE = em(165) // PlayRoulette
