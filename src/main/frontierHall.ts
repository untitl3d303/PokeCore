// Installations de la Zone de Combat à série de 7 combats (Palais, Arène ; l'Usine viendra avec sa propre définition), côté processus
// principal : socle commun (état dans save.tent.halls, série, Points de Combat, maître, dresseur suivant). Les fonctions propres à chaque
// installation sont dans frontierPalace.ts et frontierArena.ts ; les combats dans frontierHallBattle.ts.
import { VAR_OBJ_GFX_ID_0 } from '@shared/battleTent'
import { MAX_POINTS, MAX_STREAK, STAGES, battlePoints, brainStatus, brainSymbol, pickFacilityOpponent, towerOf } from '@shared/frontier'
import { HALL_DATA_ACTIVE, HALL_DATA_PRIZE, HALL_DATA_STREAK, hallActive, hallOf, hallStreak, setHallActive, setHallStreak, type HallDef, type HallState } from '@shared/frontierHalls'
import type { TowerCall } from './frontierTower'

export const VAR_RESULT = 0x800d
const FOES = 3 // FRONTIER_PARTY_SIZE : monstres de l'adversaire (Palais simple et double, Arène)

export interface HallCtx extends TowerCall {
  h: HallDef
  st: HallState
  lvl: number
  streak: number
}

// Défi remis à zéro (InitPalaceChallenge / InitArenaChallenge) : l'équipe choisie (s.own) est gardée, le retour à l'accueil = ici.
export function hallInit(c: HallCtx): void {
  const { s, h, st, lvl } = c
  Object.assign(s, { status: 0, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], foes: [], opponent: 0, lobby: c.here ?? undefined, facility: h.kind })
  st.brain = false
  if (!hallActive(st, h, st.mode, lvl)) setHallStreak(st, h, st.mode, lvl, 0)
}

// GetPalaceData / GetArenaData
export function hallGet(c: HallCtx): void {
  const { st, h, lvl } = c
  const what = c.v[1]
  if (what === HALL_DATA_PRIZE) c.set(VAR_RESULT, st.prize)
  else if (what === HALL_DATA_STREAK) c.set(VAR_RESULT, hallStreak(st, h, st.mode, lvl))
  else if (what === HALL_DATA_ACTIVE) c.set(VAR_RESULT, hallActive(st, h, st.mode, lvl) ? 1 : 0)
}

// SetPalaceData / SetArenaData
export function hallSet(c: HallCtx): void {
  const { st, h, lvl } = c
  const [, what, val] = c.v
  if (what === HALL_DATA_PRIZE) st.prize = val
  else if (what === HALL_DATA_STREAK) setHallStreak(st, h, st.mode, lvl, val)
  else if (what === HALL_DATA_ACTIVE) setHallActive(st, h, st.mode, lvl, val !== 0)
}

// IncrementWinStreak
export function hallIncrement(c: HallCtx): void {
  const { st, h, lvl, streak } = c
  if (streak < MAX_STREAK) setHallStreak(st, h, st.mode, lvl, streak + 1)
}

// Defaite du joueur ou fin de défi : appelés par les scripts du hall (CallFrontierUtilFunc, installation en cours).
export function hallUtil(c: HallCtx): boolean {
  const { s, f, h, st, out, set } = c
  switch (c.v[0]) {
    case 7: case 8: case 19: set(VAR_RESULT, 0); return true // fenêtre des records, émission de télé, enregistrement du combat : rien
    case 9: set(VAR_RESULT, f ? brainStatus(f, h.facility, st.mode, c.streak, c.symbols) : 0); return true
    case 10: set(VAR_RESULT, st.brain ? 1 : 0); return true
    case 11: { // GiveBattlePoints : table [série][installation][mode], Points de Combat communs à toutes les installations
      const p = f ? battlePoints(f, h.rooms ? Math.floor(c.streak / h.rooms) * STAGES : c.streak, h.facility, st.mode, !!st.brain) : 0 // Fosse : un défi = 14 salles
      const t = towerOf(s)
      t.bp = Math.min(MAX_POINTS, t.bp + p)
      out.str = { 0: String(p) }
      return true
    }
    case 17: hallIncrement(c); return true
    case 22: // SetFacilityBrainObjectEvent : le prochain adversaire est le maître, équipe d'argent ou d'or selon ses symboles
      st.brain = true
      st.brainSymbol = f ? brainSymbol(f, h.facility, c.streak, c.symbols) : 0
      if (f) set(VAR_OBJ_GFX_ID_0, f.brainGfxAll?.[h.facility] ?? f.brainGfx)
      return true
  }
  return false
}

// tower_setopponent : dresseur suivant (tranche de la série de l'installation), son équipe de 3 et son image de personnage
export function hallSetOpponent(c: HallCtx): void {
  const { s, d, f, st } = c
  if (!f || !d) return
  pickFacilityOpponent(f, s, c.lvl, FOES, c.streak, Math.random)
  st.brain = false
  c.set(VAR_OBJ_GFX_ID_0, d.objGfx[f.trainers[s.opponent]?.cls] ?? 0)
}

// Contexte d'un appel : installation, état, niveau, série en cours.
export function hallCtx(c: TowerCall, h: HallDef): HallCtx {
  const st = hallOf(c.s, h)
  if (c.mode === 0 || c.mode === 1) st.mode = h.modes > 1 ? c.mode : 0
  const lvl = c.s.lvlMode === 1 ? 1 : 0
  return { ...c, h, st, lvl, streak: hallStreak(st, h, st.mode, lvl) }
}
