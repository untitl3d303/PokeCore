// Fan Club des dresseurs de Nénucrique (Émeraude, specials EM166, 167, 168, 170, 346, 347, 349) : fans du joueur dans VAR_FANCLUB
// (bits 8 à 15 = les 8 membres ; la suite est dans leagueSpecials). Pas de combats en réseau : les membres qui ne sont pas fans
// parlent d'un champion du jeu (nom lu dans la ROM), l'intervieweur reste caché, les émissions de télé n'existent pas.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const FAN = { isFan: em(166), count: em(167), name: em(168), lose: em(170), tvMix: em(346), hideInterviewer: em(347), tvSpecial: em(349) }
export const FAN_SPECIALS = Object.values(FAN)
const VAR_FANCLUB = 0x4041
const VAR_TIMER = 0x4042
const VAR_RESULT = 0x800d
const FIRST = 8 // premier membre (FANCLUB_MEMBER1)
const MEMBERS = 8
const LOSE_ORDER = [8, 13, 14, 11, 10, 12, 15, 9] // PlayerLoseRandomTrainerFan
// membre (8 à 15) -> champion cité s'il n'a pas de nom de joueur (indice dans NPC_TRAINER_IDS : Wallace, Steven, Brawly, Winona, Phoebe, Glacia)
const NPC_OF = [0, 0, 3, 1, 0, 4, 5, 0]
export const NPC_TRAINER_IDS = [335, 804, 0, 270, 262, 263] // numéros de dresseur de la ROM d'Émeraude (Brawly : jamais cité par un membre)

export interface FanDeps {
  hours: number // heures de jeu
  names: string[] // noms des 6 champions (ordre NPC_TRAINER_IDS), lus dans la table des dresseurs de la ROM
  rand: () => number
}

export const fansOf = (bits: number): number => Array.from({ length: MEMBERS }, (_, i) => (bits >> (FIRST + i)) & 1).reduce((a, b) => a + b, 0)

// TryLoseFansFromPlayTime : à partir de 5 fans, un fan part toutes les 12 heures de jeu (jamais le dernier)
export function loseFansFromPlayTime(vars: Record<number, number>, hours: number, rand: () => number): void {
  if (hours >= 999) return
  for (let i = 0; i <= MEMBERS; i++) {
    let bits = vars[VAR_FANCLUB] ?? 0
    if (fansOf(bits) < 5) {
      vars[VAR_TIMER] = hours
      return
    }
    if (i === MEMBERS || hours - (vars[VAR_TIMER] ?? 0) < 12) return
    if (fansOf(bits) > 1) {
      let idx = 0
      let done = false
      for (let k = 0; k < MEMBERS && !done; k++) {
        if (!((bits >> LOSE_ORDER[k]) & 1)) continue
        idx = k
        if (rand() < 0.5) {
          bits ^= 1 << LOSE_ORDER[k]
          done = true
        }
      }
      if (!done && (bits >> LOSE_ORDER[idx]) & 1) bits ^= 1 << LOSE_ORDER[idx]
      vars[VAR_FANCLUB] = bits
    }
    vars[VAR_TIMER] = (vars[VAR_TIMER] ?? 0) + 12
  }
}

export function fanSpecial(id: number, ctx: { vars: Record<number, number>; buffers: string[] }, d: FanDeps): number {
  const { vars } = ctx
  const res = (n: number): number => {
    vars[VAR_RESULT] = n & 0xffff
    return n
  }
  const bits = vars[VAR_FANCLUB] ?? 0
  if (id === FAN.isFan) return res((bits >> (vars[0x8004] ?? 0)) & 1)
  if (id === FAN.count) return res(fansOf(bits))
  if (id === FAN.name) {
    ctx.buffers[0] = d.names[NPC_OF[(vars[0x8004] ?? FIRST) - FIRST] ?? 0] ?? ''
    return 0
  }
  if (id === FAN.lose) {
    loseFansFromPlayTime(vars, d.hours, d.rand)
    return 0
  }
  if (id === FAN.hideInterviewer) return res(1) // pas de combats en réseau : l'intervieweur reste caché
  return res(0) // émissions de télé (EM346, EM349) : pas de télé
}
