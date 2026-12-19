// Repaires, Algatia et Grotte Tréfonds (Émeraude) : specials de petite taille.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

export const EM_UPDATE_SHOAL_TIDE = em(213) // UpdateShoalTideFlag : marée de la Grotte Tréfonds selon l'heure (si on vient du dehors)
export const EM_GET_WEEK_COUNT = em(259) // GetWeekCount : semaines depuis le réglage de l'horloge (Centre spatial)
export const EM_POKEBLOCK_BY_NATURE = em(280) // GetPokeblockNameByMonNature : bloc aimé par le 1er monstre ({STR_VAR_1}), 0 = nature neutre
export const EM_HAS_SECRET_BASE = em(7) // CheckPlayerHasSecretBase : pas de bases secrètes chez nous (0)
export const EM_SECRET_BASE_MAP = em(281) // GetSecretBaseNearbyMapName : jamais atteint sans base
export const SHOAL_TIDE_FLAG = 0x89a // FLAG_SYS_SHOAL_TIDE (0x860 + 0x3A), lu par les scripts de la Grotte Tréfonds (vérifié par romLeague)

// Marée haute (drapeau posé) selon l'heure 0..23 : table du jeu (24 octets dans le code, trouvés par motif dans le test).
export const TIDE_BY_HOUR = [1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1]
export const isHighTide = (hour: number): boolean => TIDE_BY_HOUR[hour % 24] === 1
