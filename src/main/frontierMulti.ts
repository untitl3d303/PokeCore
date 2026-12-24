// Tour de Combat, combat multi avec un partenaire de l'ordinateur (processus principal) : candidats, phrases, adversaires, combat.
// Comme en simple : des COPIES des monstres, l'équipe du joueur ne change jamais.
import { VAR_OBJ_GFX_ID_0, speechText, type TentData, type TentState } from '@shared/battleTent'
import { LEVEL_50, LEVEL_OPEN_MIN, LVL_50, fixedIv, streakOf, towerOf, type FrontierData } from '@shared/frontier'
import {
  FIRST_CANDIDATE_ID, PARTNER_MSG, TOWER_LOAD_PARTNERS, TOWER_PARTNER_GFX, TOWER_PARTNER_MSG, loadCandidates, multiFoes, multiOpponents,
  type MultiState
} from '@shared/towerMulti'
import type { StoredMon } from '@shared/mon'
import type { RentalMon } from '@shared/battleTent'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { rentalMon } from './battleTent'
import type { TowerCall } from './frontierTower'

const VAR_OBJ_GFX_ID_E = 0x401e
const multiOf = (s: TentState): MultiState => (towerOf(s).multi ??= { cands: [] })
const gfxOf = (d: TentData, f: FrontierData, trainer: number): number => d.objGfx[f.trainers[trainer]?.cls] ?? 0

// Monstres d'un dresseur de la Tour : IV selon le dresseur, amitié au maximum (0 avec Frustration).
export function trainerMons(f: FrontierData, trainer: number, list: RentalMon[], level: number, uid: string): StoredMon[] {
  const iv = fixedIv(trainer)
  return list
    .map((r, i) => {
      const m = rentalMon(f, r, `${uid}-${i}`, level)
      if (!m) return null
      const mon: StoredMon = { ...m, ivs: { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv }, friendship: m.moves.includes('frustration') ? 0 : 255 }
      mon.currentHp = computeStats(mon)?.hp ?? 1
      return mon
    })
    .filter((m): m is StoredMon => m !== null)
}
export const openLevel = (s: TentState): number => (s.lvlMode === 1 ? Math.max(LEVEL_OPEN_MIN, ...(s.own ?? []).map((m) => m.level)) : LEVEL_50)

// Sous-fonctions de la Tour propres au combat multi ; false = laissé au code commun.
export async function multiCall(c: TowerCall): Promise<boolean> {
  const { s, d, f, v, out, set } = c
  const sub = v[0]
  const t = towerOf(s)
  const lvl = s.lvlMode === 1 ? 1 : LVL_50
  const m = multiOf(s)
  // à deux joueurs (mode 3) : pas de partenaire à choisir, les adversaires sont tirés à la liaison
  if (t.mode !== 2 && sub !== 3 && sub !== 7) return false
  if (sub === TOWER_LOAD_PARTNERS) {
    if (!f || !d) return true
    const own = (s.own ?? []).map((x) => gameDex.species.get(x.species).num)
    m.partner = undefined
    m.cands = loadCandidates(f, lvl, streakOf(t, t.mode, lvl), own, Math.random)
    m.cands.forEach((cand, i) => set(VAR_OBJ_GFX_ID_0 + i, gfxOf(d, f, cand.trainer)))
    return true
  }
  if (sub === TOWER_PARTNER_MSG) {
    const cand = m.cands[(c.talked ?? 0) - FIRST_CANDIDATE_ID]
    const msg = v[1]
    const lines = cand && f ? f.partnerTexts?.[f.trainers[cand.trainer]?.cls] : undefined
    if (!cand || !f || !lines) return true
    const names = await loadGameNames()
    const str: Record<number, string> = { 3: lines[msg] ?? '' }
    if (msg === PARTNER_MSG.INTRO) str[0] = f.trainers[cand.trainer].name
    if (msg === PARTNER_MSG.MON1 || msg === PARTNER_MSG.MON2) {
      const mon = f.mons[cand.mons[msg - PARTNER_MSG.MON1]?.id]
      str[0] = names?.moves[mon?.moves[0] ?? 0] ?? ''
      str[1] = names?.species[mon?.species ?? 0] ?? ''
    }
    if (msg === PARTNER_MSG.ACCEPT) {
      m.partner = cand
      s.trainerIds = multiOpponents(f, cand.trainer, streakOf(t, t.mode, lvl), Math.random)
    }
    out.str = str
    return true
  }
  if (sub === TOWER_PARTNER_GFX) {
    if (f && d && m.partner) set(VAR_OBJ_GFX_ID_E, gfxOf(d, f, m.partner.trainer))
    return true
  }
  if (sub === 3) { // tower_setopponent : la paire du combat en cours
    if (!f || !d) return true
    const a = s.trainerIds[s.battleNum * 2]
    const b = s.trainerIds[s.battleNum * 2 + 1]
    if (a === undefined || b === undefined) return true
    s.opponent = a
    m.foeB = b
    s.foes = t.mode === 2 ? multiFoes(f, a, b, lvl, Math.random) : [] // à deux : tirés par celui qui fait autorité
    t.brain = false
    set(VAR_OBJ_GFX_ID_0, gfxOf(d, f, a))
    set(VAR_OBJ_GFX_ID_0 + 1, gfxOf(d, f, b))
    return true
  }
  if (sub === 7) { // tower_getopponentintro 0 / 1
    const tr = f?.trainers[v[1] === 1 ? (m.foeB ?? -1) : s.opponent]
    const names = await loadGameNames()
    out.str = { 3: tr ? speechText(tr.before, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '' }
    return true
  }
  return false
}
