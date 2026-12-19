// Specials d'Émeraude de la fin d'histoire (Ligue, Fan Club, Pacifiville, ferry), sur variables et drapeaux seulement.
// Numéros = index dans la table gSpecials de la ROM (vérifiés FR/USA : scripts/spn.mjs) ; hors Rouge Feu donc EM_SPECIAL_ONLY + n.
import { EM_SPECIAL_ONLY, specialFromEmerald } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const EM_SET_CHAMPION_SAVE_WARP = em(343) // SetChampionSaveWarp : au rechargement, retour à la maison (notre fin ramène déjà le joueur chez lui)
export const EM_FAN_CLUB_GAME_CLEAR = em(172) // UpdateTrainerFanClubGameClear
export const TRY_GAIN_FAN = specialFromEmerald(173) // Script_TryGainNewFanFromCounter (numéro Rouge Feu 170)
export const EM_SET_PACIFIDLOG_TM_DAY = em(335) // SetPacifidlogTMReceivedDay
export const EM_DAYS_UNTIL_PACIFIDLOG_TM = em(336) // GetDaysUntilPacifidlogTMAvailable
export const EM_SET_SS_TIDAL = em(206) // SetSSTidalFlag
export const EM_RESET_SS_TIDAL = em(207) // ResetSSTidalFlag
export const EM_MIRAGE_PRESENT = em(212) // IsMirageIslandPresent : sans personnalité de monstre chez nous, l'île apparaît un jour sur cinq (jour de l'horloge)
export const PORTHOLE = specialFromEmerald(273) // LookThroughPorthole : vue seule, le script se termine

export const EM_RESET_TRICK_NUGGET = em(263) // ResetTrickHouseNuggetFlag : la pépite cachée de la Maison Piège réapparaît (maître parti)
export const EM_SET_TRICK_NUGGET = em(264) // SetTrickHouseNuggetFlag : pépite ramassée à l'arrivée chez le maître
export const FLAG_TRICK_NUGGET = 0x1f5 // FLAG_HIDDEN_ITEM_TRICK_HOUSE_NUGGET (début des objets cachés 0x1F4 + 1)

export const LEAGUE_SPECIALS = [EM_RESET_TRICK_NUGGET, EM_SET_TRICK_NUGGET, EM_SET_CHAMPION_SAVE_WARP, EM_FAN_CLUB_GAME_CLEAR, TRY_GAIN_FAN, EM_SET_PACIFIDLOG_TM_DAY, EM_DAYS_UNTIL_PACIFIDLOG_TM, EM_SET_SS_TIDAL, EM_RESET_SS_TIDAL, EM_MIRAGE_PRESENT, PORTHOLE]

const VAR_FANCLUB = 0x4041
const VAR_FANCLUB_TIMER = 0x4042
const VAR_LILYCOVE_FAN_CLUB_STATE = 0x4095
const VAR_PACIFIDLOG_TM_DAY = 0x40c2
export const VAR_CRUISE_STEPS = 0x404a
export const FLAG_CRUISE_MODE = 0x88d // SYSTEM_FLAGS (0x860) + 0x2D
export const CRUISE_MAX_STEPS = 205 // SS_TIDAL_MAX_STEPS (field_specials.h) : pas de la traversee avant l'arrivee
const FAN_FIRST = 7 // bit « premiers fans reçus »
const FAN_MEMBERS = [8, 9, 10, 11, 12, 13, 14, 15]
const HIDE_FAN_CLUB = [0x315, 0x316, 0x317, 0x318, 0x2da] // vieille dame, garçon, petit garçon, dame, intervieweur
const DRAKE_INCREMENT = 2 // FANCOUNTER_DEFEATED_DRAKE (VAR_0x8004 = 0)
const INCREMENTS = [2, 1, 2, 1]

export interface LeagueState {
  vars: Record<number, number>
  setFlag(f: number, on: boolean): void
  hours?: number // heures de jeu (minuteur des fans)
  days?: number // jours écoulés (horloge du jeu)
}

export const todayOnClock = (now = Date.now()): number => Math.floor((now - Date.UTC(2000, 0, 1)) / 86400000)

// Retourne le résultat à mettre dans VAR_RESULT (ou undefined si le special n'en donne pas)
export function leagueSpecial(id: number, s: LeagueState, arg = 0, rand: () => number = Math.random): number | undefined {
  const v = s.vars
  const bits = (): number => v[VAR_FANCLUB] ?? 0
  if (id === EM_FAN_CLUB_GAME_CLEAR) {
    if (!((bits() >> FAN_FIRST) & 1)) {
      v[VAR_FANCLUB] = bits() | (1 << FAN_FIRST) | (1 << 13) | (1 << 8) | (1 << 10) // 3 premiers fans
      v[VAR_FANCLUB_TIMER] = s.hours ?? 0
      for (const f of HIDE_FAN_CLUB) s.setFlag(f, false)
      v[VAR_LILYCOVE_FAN_CLUB_STATE] = 1
    }
  } else if (id === TRY_GAIN_FAN) {
    const inc = INCREMENTS[arg] ?? DRAKE_INCREMENT
    if ((v[VAR_LILYCOVE_FAN_CLUB_STATE] ?? 0) === 2) {
      const count = bits() & 0x7f
      if (count + inc > 19) {
        const fans = FAN_MEMBERS.filter((b) => (bits() >> b) & 1).length
        if (fans < 3) {
          let pick = 0
          let done = false
          for (let i = 0; i < FAN_MEMBERS.length && !done; i++) {
            if ((bits() >> FAN_MEMBERS[i]) & 1) continue
            pick = i
            if (rand() < 0.5) done = true
          }
          v[VAR_FANCLUB] = (bits() | (1 << FAN_MEMBERS[pick])) & ~0x7f
        } else v[VAR_FANCLUB] = (bits() & ~0x7f) | 20
      } else v[VAR_FANCLUB] = bits() + inc
    }
    return bits() & 0x7f
  } else if (id === EM_SET_PACIFIDLOG_TM_DAY) {
    v[VAR_PACIFIDLOG_TM_DAY] = (s.days ?? todayOnClock()) & 0xffff
    return v[VAR_PACIFIDLOG_TM_DAY]
  } else if (id === EM_DAYS_UNTIL_PACIFIDLOG_TM) {
    const d = (s.days ?? todayOnClock()) - (v[VAR_PACIFIDLOG_TM_DAY] ?? 0)
    return d >= 7 ? 0 : 7 - Math.max(0, d)
  } else if (id === EM_MIRAGE_PRESENT) return (s.days ?? todayOnClock()) % 5 === 0 ? 1 : 0
  else if (id === EM_SET_SS_TIDAL) {
    s.setFlag(FLAG_CRUISE_MODE, true)
    v[VAR_CRUISE_STEPS] = 0
  } else if (id === EM_RESET_SS_TIDAL) s.setFlag(FLAG_CRUISE_MODE, false)
  else if (id === EM_SET_TRICK_NUGGET || id === EM_RESET_TRICK_NUGGET) {
    v[0x8004] = FLAG_TRICK_NUGGET
    s.setFlag(FLAG_TRICK_NUGGET, id === EM_SET_TRICK_NUGGET)
  }
  return undefined
}

// Défaite (script de la ROM EventScript_WhiteOut) : le Conseil des 4 se réinitialise, il faut tout recommencer depuis le hall de la Ligue.
export const ELITE_FOUR_FLAGS = [0x4fb, 0x4fc, 0x4fd, 0x4fe] // FLAG_DEFEATED_ELITE_4_SIDNEY..DRAKE (le Maître n'a pas de drapeau : Panthéon à la 1re victoire)
export const VAR_ELITE_4_STATE = 0x409c
export function resetEliteFour(state: { flags: number[]; vars: Record<number, number> }): void {
  state.flags = state.flags.filter((f) => !ELITE_FOUR_FLAGS.includes(f))
  state.vars[VAR_ELITE_4_STATE] = 0
}
