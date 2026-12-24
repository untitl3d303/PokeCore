// Combat contre le propriétaire de la base secrète d'un ami (Émeraude) : équipe envoyée avec sa base, apparence, argent.
// Comme le jeu : espèce, niveau, attaques, objet et EV moyens voyagent ; l'ordinateur joue la copie, IV 15 partout.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n

export const EM_SB_BATTLE = {
  prepare: em(16), // PrepSecretBaseBattleFlags
  state: em(17), // GetSecretBaseOwnerAndState
  ownerGfx: em(22), // SetSecretBaseOwnerGfxId
  setBattled: em(25), // SetBattledOwnerFromResult
  declined: em(354), // DeclinedSecretBaseBattle (compteur de télé)
  drew: em(355),
  won: em(356),
  lost: em(357)
}
export const SB_BATTLE_SPECIALS = [EM_SB_BATTLE.state, EM_SB_BATTLE.ownerGfx, EM_SB_BATTLE.setBattled]
export const SPECIAL_BATTLE_SECRET_BASE = 1 // DoSpecialTrainerBattle
export const SB_TRAINER = 0x40000 // pseudo-numéro de dresseur (trainerStart, image, musique)
export const VAR_OWNER_GFX = 0x401f // VAR_OBJ_GFX_ID_F : personnage du propriétaire
export const FLAG_HIDE_OWNER = 0xad
export const SB_PARTY_MAX = 6
export const SB_OWNER_KINDS = 10
export const SB_IV = 15
export const SB_PRIZE_PER_LEVEL = 20

// Appels internes (processus principal)
export const SB_BATTLE_API = { owner: 0x1f20, today: 0x1f21, setToday: 0x1f22, start: 0x1f23 }
export const SB_BATTLE_API_ALL = Object.values(SB_BATTLE_API)

export interface SbOwnerRom {
  gfx: number[]
  cls: number[]
  pic: number[]
  defeat: string[]
}

export interface SbMon {
  species: number // numéro national
  level: number
  moves: number[] // numéros d'attaques
  item: number // numéro d'objet de la ROM (0 = aucun)
  ev: number // moyenne des 6 EV, appliquée aux 6
}
export interface SbOwner {
  gender: 0 | 1
  trainerId: number
  party: SbMon[]
}

export const ownerType = (o: { gender: number; trainerId: number }): number => ((o.trainerId & 0xff) % 5) + (o.gender ? 5 : 0)

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

// Équipe reçue (non fiable) : forme et bornes. Les espèces et attaques inconnues ici sont retirées à la création du combat.
export function cleanOwner(raw: unknown): SbOwner | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Partial<SbOwner>
  if (!int(o.trainerId, 0, 0xffff) || !Array.isArray(o.party)) return undefined
  const party = o.party.slice(0, SB_PARTY_MAX).flatMap((x) => {
    const m = x as Partial<SbMon> | null
    if (!m || !int(m.species, 1, 2000) || !int(m.level, 1, 100)) return []
    const moves = Array.isArray(m.moves) ? [...new Set(m.moves.slice(0, 4).filter((v) => int(v, 1, 1000)))] : []
    if (moves.length === 0) return []
    return [{ species: m.species, level: m.level, moves, item: int(m.item, 0, 0xffff) ? m.item : 0, ev: int(m.ev, 0, 85) ? m.ev : 0 }]
  })
  return { gender: o.gender === 1 ? 1 : 0, trainerId: o.trainerId, party }
}

export interface SbVisit {
  type: number // apparence (0..9)
  gfx: number
  ready: boolean // une équipe à affronter
  fought: boolean // déjà vu aujourd'hui
  defeat: string
}
