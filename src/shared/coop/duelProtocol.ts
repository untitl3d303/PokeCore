// Messages réseau du combat entre joueurs (enveloppe { type: 'duel', m } dans netProtocol).
// Tout ce qui arrive du réseau est revérifié ici avant d'être utilisé.
import type { BattleAction, BattleView } from '../battle'
import type { StoredMon } from '../mon'
import { cleanRules, cleanStake, cleanTeam, type DuelEndReason, type DuelRules, type DuelState, type Side, type Stake } from './duel'
import type { DuelResultOut } from './reconcile'

export type DuelMsg =
  | { k: 'propose'; id: string; auto?: boolean } // « je te propose un combat » (auto = PvP automatique en se croisant)
  | { k: 'answer'; id: string; yes: boolean; certifiable: boolean }
  | { k: 'state'; state: DuelState } // proposeur -> invité : état complet (réglages, mises, validations, phase)
  | { k: 'stake'; id: string; stake: Stake } // invité -> proposeur
  | { k: 'ready'; id: string; ready: boolean } // invité -> proposeur
  | { k: 'cancel'; id: string; reason: string }
  | { k: 'team'; id: string; team: StoredMon[] } // invité -> proposeur, au début du combat
  | { k: 'view'; id: string; view: BattleView } // proposeur -> invité : écran de combat vu par l'invité
  | { k: 'act'; id: string; action: BattleAction } // invité -> proposeur : son choix
  | { k: 'result'; id: string; winner: Side | null; reason: DuelResultOut['reason'] } // autorité -> invité : SEUL résultat qui compte (null = annulé)
  | { k: 'ack'; id: string } // invité -> autorité : résultat appliqué
  | { k: 'query'; id: string } // invité -> autorité (après une coupure) : « quel est le résultat ? »
  | { k: 'ping'; id: string }

const ID_RE = /^[a-z0-9-]{4,40}$/
const REASONS: DuelEndReason[] = ['ko', 'forfeit', 'disconnect']
const RESULT_REASONS: DuelResultOut['reason'][] = [...REASONS, 'cancel']
const PHASES = ['proposed', 'setup', 'starting', 'battle', 'done', 'cancelled']
const ACTIONS = ['move', 'switch', 'run']

export function newDuelId(rand: () => number = Math.random): string {
  return `d${Date.now().toString(36)}-${Math.floor(rand() * 0x7fffffff).toString(36)}`
}

function cleanAction(raw: unknown): BattleAction | null {
  const a = (raw ?? {}) as Record<string, unknown>
  if (typeof a.type !== 'string' || !ACTIONS.includes(a.type)) return null
  if (a.type === 'run') return { type: 'run' }
  if (!Number.isInteger(a.index) || (a.index as number) < 0 || (a.index as number) > 5) return null
  return { type: a.type as 'move' | 'switch', index: a.index as number }
}

function cleanState(raw: unknown): DuelState | null {
  const s = (raw ?? {}) as Record<string, unknown>
  const pair = (v: unknown): v is [unknown, unknown] => Array.isArray(v) && v.length === 2
  if (typeof s.id !== 'string' || !ID_RE.test(s.id) || !pair(s.players) || !pair(s.stakes) || !pair(s.ready) || !pair(s.certifiable)) return null
  if (typeof s.phase !== 'string' || !PHASES.includes(s.phase)) return null
  const players = s.players.map((p) => String(p).slice(0, 16)) as [string, string]
  return {
    id: s.id,
    players,
    phase: s.phase as DuelState['phase'],
    rules: cleanRules(s.rules),
    stakes: [cleanStake(s.stakes[0]), cleanStake(s.stakes[1])],
    ready: [s.ready[0] === true, s.ready[1] === true],
    certifiable: [s.certifiable[0] === true, s.certifiable[1] === true],
    ...(s.winner === 0 || s.winner === 1 ? { winner: s.winner } : {}),
    ...(REASONS.includes(s.reason as DuelEndReason) ? { reason: s.reason as DuelEndReason } : {}),
    ...(typeof s.cancelReason === 'string' ? { cancelReason: s.cancelReason.slice(0, 120) } : {}),
    ...(s.auto === true ? { auto: true } : {})
  }
}

// Message reçu : nettoyé, ou null s'il est mal formé.
export function parseDuelMsg(raw: unknown): DuelMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.k === 'state') {
    const state = cleanState(m.state)
    return state ? { k: 'state', state } : null
  }
  if (typeof m.id !== 'string' || !ID_RE.test(m.id)) return null
  const id = m.id
  switch (m.k) {
    case 'propose':
      return m.auto === true ? { k: 'propose', id, auto: true } : { k: 'propose', id }
    case 'answer':
      return { k: 'answer', id, yes: m.yes === true, certifiable: m.certifiable === true }
    case 'stake':
      return { k: 'stake', id, stake: cleanStake(m.stake) }
    case 'ready':
      return { k: 'ready', id, ready: m.ready === true }
    case 'cancel':
      return { k: 'cancel', id, reason: typeof m.reason === 'string' ? m.reason.slice(0, 120) : '' }
    case 'team': {
      const team = cleanTeam(m.team)
      return team.length > 0 ? { k: 'team', id, team } : null
    }
    case 'view':
      return m.view && typeof m.view === 'object' ? { k: 'view', id, view: m.view as BattleView } : null
    case 'act': {
      const action = cleanAction(m.action)
      return action ? { k: 'act', id, action } : null
    }
    case 'result':
      return (m.winner === 0 || m.winner === 1 || m.winner === null) && RESULT_REASONS.includes(m.reason as DuelResultOut['reason'])
        ? { k: 'result', id, winner: m.winner, reason: m.reason as DuelResultOut['reason'] }
        : null
    case 'ack':
    case 'query':
    case 'ping':
      return { k: m.k, id }
  }
  return null
}

// --- Canal IPC renderer <-> main (une seule entrée « duel:call », un seul évènement « duel:update ») ---
export interface DuelLocation {
  group: number
  index: number
  x: number
  y: number
}
export type DuelRequest =
  | { op: 'assets' } // -> DuelAssets
  | { op: 'check'; stake: Stake } // -> { error: string | null; stake: Stake } (mise vérifiée, avec les données du monstre)
  | { op: 'team'; rules: DuelRules } // -> StoredMon[] (équipe préparée pour ce combat)
  | { op: 'escrow'; id: string; opponent: string; stake: Stake; theirStake: Stake; side: Side; certifiable: boolean; location: DuelLocation | null } // -> { error } | { stake } (partie sauvegardée)
  | { op: 'start'; id: string; names: [string, string]; teams: [StoredMon[], StoredMon[]]; staked?: boolean } // proposeur seulement -> { ok, error? }
  | { op: 'act'; side: Side; action: BattleAction }
  | { op: 'forfeit'; side: Side; reason: DuelEndReason }
  | { op: 'stop' } // arrête le simulateur sans résultat
  | { op: 'localize'; view: BattleView } // invité : vue reçue traduite avec sa propre ROM -> BattleView
  // Règlement (src/shared/coop/reconcile.ts) : l'autorité décide, l'invité applique ce qu'elle a décidé.
  | { op: 'decide'; id: string; guest: string; winner: Side | null; reason: DuelResultOut['reason']; location: DuelLocation | null } // autorité -> DuelSettled
  | { op: 'apply'; id: string; winner: Side | null; draw?: boolean; location: DuelLocation | null } // invité -> DuelSettled
  | { op: 'answer'; id: string; guest: string; location: DuelLocation | null } // autorité interrogée -> DuelResultOut | null
  | { op: 'acked'; id: string; location: DuelLocation | null } // autorité : l'invité a appliqué
  | { op: 'journal' } // -> DuelJournal
  | { op: 'recover'; activeId: string | null; location: DuelLocation | null } // au lancement -> { message: string | null }

export interface DuelSettled {
  done: boolean // false = déjà réglé
  message: string | null
}
export interface DuelJournal {
  pending: { id: string; opponent: string; side: Side | null } | null // ma mise bloquée
  outbox: DuelResultOut[] // résultats à remettre (autorité)
}

export type DuelUpdate = { kind: 'view'; side: Side; view: BattleView } | { kind: 'end'; winner: Side | null; reason: DuelEndReason }
export type { DuelResultOut }
