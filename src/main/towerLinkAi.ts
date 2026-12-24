// Tour de Combat à deux : l'ordinateur tient une place du combat, avec l'IA déjà présente.
// Adversaires : IA des dresseurs de la ROM (battleAi), aux réglages de la Zone de Combat du jeu ; ami absent ou trop lent : le
// partenaire de l'ordinateur (battlePartner). Cibles : foeDoublesCommand, comme dans la Tour avec partenaire.
// L'ordinateur ne fait que LIRE le simulateur : son tirage est mis de côté pendant la réflexion, sinon les deux écrans se décalent.
import type { Side } from '@pkmn/sim'
import type { BattleAction, BattleView } from '@shared/battle'
import type { AiData } from '@shared/battleAiData'
import { chooseAiMove } from './battleAi'
import { foeDoublesCommand } from './battleDoubles'
import { partnerPick } from './battlePartner'
import type { PvpSession } from './duelBattle'

export const FRONTIER_AI = 7 // AI_SCRIPT_CHECK_BAD_MOVE | TRY_TO_FAINT | CHECK_VIABILITY (tout combat de la Zone de Combat)

export interface AutoChoice {
  action: BattleAction
  aim?: { side: 0 | 1; slot: number } // cible prévue, donnée quand le menu des cibles s'ouvre
}

export function autoChoice(session: PvpSession, p: number, view: BattleView, ai: AiData | null, rng: () => number, aim?: AutoChoice['aim']): AutoChoice | null {
  if (view.targetPrompt) {
    const i = view.targetPrompt.options.findIndex((o) => o.side === (aim?.side ?? 1) && (aim === undefined || o.slot === aim.slot))
    return { action: { type: 'target', index: Math.max(0, i) } }
  }
  if (view.mustSwitch) {
    const i = view.party.findIndex((m) => !m.active && !m.fainted)
    return i < 0 ? null : { action: { type: 'switch', index: i } }
  }
  const battle = session.sim
  const moves = session.request(p)?.active?.[0]?.moves
  if (!battle || !moves?.length) return null
  const sides = battle.sides
  const team = p % 2
  const slot = p >= 2 ? 1 : 0
  const pair = (t: number): Side => ({ active: [sides[t].active[0], sides[t + 2].active[0]] }) as unknown as Side
  const usable = moves.map((m) => !m.disabled && (m.pp ?? 1) > 0)
  const req = { active: [0, 1].map((s) => ({ moves: s === slot ? moves : [] })) }
  const prng = battle.prng
  battle.prng = prng.clone()
  let cmd = ''
  try {
    cmd = foeDoublesCommand(req, pair(team), pair(1 - team), (mon, target) => {
      // équipe 1 = les adversaires (IA des dresseurs) ; équipe 0 = un ami remplacé (partenaire)
      const i = team === 1 && ai ? chooseAiMove({ data: ai, flags: FRONTIER_AI }, mon, sides[p], target, sides[target.side.n], usable, view.turn, rng) : partnerPick(mon, target, moves, rng)
      return usable[i] ? i : Math.max(0, usable.indexOf(true))
    }, rng)
  } catch {
    cmd = '' // état inattendu : première attaque jouable
  } finally {
    battle.prng = prng
  }
  const m = /^move (\d+)(?: (-?\d+))?/.exec(cmd.split(', ')[slot] ?? '')
  const index = m ? Number(m[1]) - 1 : view.moves.findIndex((x) => !x.disabled)
  if (index < 0) return null
  const loc = m?.[2] ? Number(m[2]) : 0
  return { action: { type: 'move', index }, ...(loc ? { aim: { side: loc > 0 ? 1 : 0, slot: Math.abs(loc) - 1 } } : {}) }
}
