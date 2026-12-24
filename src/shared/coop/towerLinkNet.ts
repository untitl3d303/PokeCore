// Tour de Combat à deux joueurs : messages du salon. L'hôte du salon (s'il joue, sinon le premier des deux noms) fait autorité :
// adversaires, graine du combat, ordre des choix. Chaque écran rejoue le même combat (même graine, mêmes choix dans le même ordre),
// ce qui permet à l'autre de le finir seul si son ami disparaît. Tout est borné et vérifié ici.
import type { BattleAction, BattleView } from '../battle'
import type { StoredMon } from '../mon'
import { cleanTeam } from './duel'

export const LINK_MONS = 2 // monstres de chaque joueur
export const LINK_STAGES = 7
export const MAX_LOG = 2000
export const MAX_VIEW = 100_000 // caractères d'une vue relayée

export interface LinkEntry { p: number; a: BattleAction } // joueur du simulateur (0 à 3) et son choix
export interface LinkPlan {
  lvl: 0 | 1
  trainerIds: number[] // 2 adversaires par combat
  team: StoredMon[] // équipe de celui qui fait autorité
  gender: 0 | 1
}
export interface LinkReady { lvl: 0 | 1; gender: 0 | 1; team: StoredMon[] }

export type LinkMsg = { type: 'tower'; sid: number } & (
  | { k: 'ask' }
  | { k: 'answer'; yes: boolean }
  | ({ k: 'ready' } & LinkReady)
  | ({ k: 'go' } & LinkPlan)
  | { k: 'fail'; code: number; n: number } // sélections incompatibles (mêmes codes que le jeu)
  | { k: 'battle'; b: number; seed: number[]; teams: StoredMon[][] }
  | { k: 'act'; b: number; c: number; a: BattleAction } // choix de l'invité, numéroté
  // c : dernier choix de l'invité pris en compte ; marks : empreintes du simulateur de l'autorité ; won : son résultat (fait foi)
  | { k: 'log'; b: number; from: number; c: number; entries: LinkEntry[]; marks: number[]; won?: boolean }
  | { k: 'desync'; b: number } // ma réplique reste décalée : envoie-moi ma vue
  | { k: 'view'; b: number; n: number; view: BattleView }
  | { k: 'ping'; b: number; have: number } // have : entrées appliquées ; -1 = combat pas encore reçu
  | { k: 'stand'; b: number; retire: boolean; re?: boolean }
  | { k: 'bye' }
)

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
const bit = (v: unknown): v is 0 | 1 => v === 0 || v === 1
const team = (raw: unknown): StoredMon[] | null => {
  const t = cleanTeam(raw)
  return t.length === LINK_MONS && Array.isArray(raw) && raw.length === LINK_MONS ? t : null
}

export function cleanAction(raw: unknown): BattleAction | null {
  const a = raw as { type?: unknown; index?: unknown } | null
  if (!a || typeof a !== 'object') return null
  if (a.type === 'run') return { type: 'run' }
  if ((a.type === 'move' || a.type === 'switch') && int(a.index, 0, 5)) return { type: a.type, index: a.index }
  if (a.type === 'target' && int(a.index, -1, 5)) return { type: 'target', index: a.index }
  return null
}

export function parseLinkMsg(raw: unknown): LinkMsg | null {
  const m = raw as Record<string, unknown> | null
  if (!m || typeof m !== 'object' || m.type !== 'tower' || !int(m.sid, 1, 0x7fffffff)) return null
  const head = { type: 'tower' as const, sid: m.sid }
  switch (m.k) {
    case 'ask':
    case 'bye':
      return { ...head, k: m.k }
    case 'answer':
      return typeof m.yes === 'boolean' ? { ...head, k: 'answer', yes: m.yes } : null
    case 'ready': {
      const t = team(m.team)
      return t && bit(m.lvl) && bit(m.gender) ? { ...head, k: 'ready', lvl: m.lvl, gender: m.gender, team: t } : null
    }
    case 'go': {
      const t = team(m.team)
      const ids = m.trainerIds
      if (!t || !bit(m.lvl) || !bit(m.gender) || !Array.isArray(ids) || ids.length !== LINK_STAGES * 2 || !ids.every((x) => int(x, 0, 999))) return null
      return { ...head, k: 'go', lvl: m.lvl, gender: m.gender, team: t, trainerIds: [...(ids as number[])] }
    }
    case 'fail':
      return int(m.code, 1, 15) && int(m.n, 0, 2) ? { ...head, k: 'fail', code: m.code, n: m.n } : null
    case 'battle': {
      if (!int(m.b, 0, LINK_STAGES - 1) || !Array.isArray(m.seed) || m.seed.length !== 4 || !m.seed.every((x) => int(x, 0, 0xffff))) return null
      if (!Array.isArray(m.teams) || m.teams.length !== 4) return null
      const teams = (m.teams as unknown[]).map(team)
      return teams.every((t) => t) ? { ...head, k: 'battle', b: m.b, seed: [...(m.seed as number[])], teams: teams as StoredMon[][] } : null
    }
    case 'act': {
      const a = cleanAction(m.a)
      return a && int(m.b, 0, LINK_STAGES - 1) && int(m.c, 1, MAX_LOG) ? { ...head, k: 'act', b: m.b, c: m.c, a } : null
    }
    case 'log': {
      if (!int(m.b, 0, LINK_STAGES - 1) || !int(m.from, 0, MAX_LOG) || !int(m.c, 0, MAX_LOG) || !Array.isArray(m.entries) || m.entries.length > MAX_LOG) return null
      const entries: LinkEntry[] = []
      for (const e of m.entries as ({ p?: unknown; a?: unknown } | null)[]) {
        const a = cleanAction(e?.a)
        if (!a || !int(e?.p, 0, 3)) return null
        entries.push({ p: e.p, a })
      }
      if (!Array.isArray(m.marks) || m.marks.length > MAX_LOG || !m.marks.every((x) => int(x, 0, 0xffffffff))) return null
      return { ...head, k: 'log', b: m.b, from: m.from, c: m.c, entries, marks: [...(m.marks as number[])], ...(typeof m.won === 'boolean' ? { won: m.won } : {}) }
    }
    case 'desync':
      return int(m.b, 0, LINK_STAGES - 1) ? { ...head, k: 'desync', b: m.b } : null
    case 'view': {
      const v = m.view as Partial<BattleView> | null
      if (!int(m.b, 0, LINK_STAGES - 1) || !int(m.n, 1, 1_000_000) || !v || typeof v !== 'object') return null
      if (![v.log, v.events, v.moves, v.party].every(Array.isArray) || typeof v.waiting !== 'boolean' || JSON.stringify(v).length > MAX_VIEW) return null
      return { ...head, k: 'view', b: m.b, n: m.n, view: v as BattleView }
    }
    case 'ping':
      return int(m.b, 0, LINK_STAGES - 1) && int(m.have, -1, MAX_LOG) ? { ...head, k: 'ping', b: m.b, have: m.have } : null
    case 'stand':
      return int(m.b, 0, LINK_STAGES) && typeof m.retire === 'boolean' ? { ...head, k: 'stand', b: m.b, retire: m.retire, ...(m.re === true ? { re: true } : {}) } : null
    default:
      return null
  }
}
