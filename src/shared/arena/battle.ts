// Combat de l'Arène : format du simulateur, monstres préparés pour le combat, messages réseau.
// L'hôte de l'arène fait tourner le simulateur ; chaque combattant lui envoie son équipe et ses choix,
// il renvoie à chacun SA vue du combat (comme le combat entre joueurs, shared/coop/duelProtocol).
import type { BattleAction, BattleView } from '../battle'
import type { StoredMon } from '../mon'
import { cleanForm } from '../unown'
import { cleanTeam, type DuelEndReason } from '../coop/duel'
import type { LegitContext } from './legit'
import { ruleGen, type ArenaRules } from './rules'

// Combattant, dans l'ordre du simulateur : 0 = p1, 1 = p2, 2 = p3, 3 = p4 (2 contre 2 : 0 et 2 contre 1 et 3).
export type ArenaSide = 0 | 1 | 2 | 3
export type ArenaTeam = 0 | 1 // équipe = combattant % 2
export const isArenaSide = (v: unknown): v is ArenaSide => v === 0 || v === 1 || v === 2 || v === 3

// Monstre envoyé à l'hôte : le monstre et ce que sa partie dit de lui (taux de Shiny, Super Bonbon, triche).
export interface ArenaWireMon {
  mon: StoredMon
  ctx?: LegitContext
}

// Format du simulateur : génération des règles, sans aperçu d'équipe du simulateur, clause Sommeil appliquée en combat.
// (Les autres clauses sont vérifiées sur l'équipe avant le combat : main/arenaLegal.)
export function arenaFormat(rules: Pick<ArenaRules, 'gens' | 'clauses'>, kind: 'single' | 'double' | 'multi' = 'single'): string {
  const gen = ruleGen(rules)
  // avant la 5e génération il n'y a pas d'aperçu : le simulateur refuse de lancer un combat où on l'enlève
  const noPreview = gen < 5 ? [] : ['!Team Preview']
  const custom = [...noPreview, ...(rules.clauses.sleep ? ['Sleep Clause Mod'] : [])]
  return `gen${gen}${kind === 'single' ? '' : kind === 'double' ? 'doubles' : 'multi'}customgame${custom.length ? '@@@' + custom.join(',') : ''}`
}

// Copie du monstre pour ce combat seulement : soigné, PP pleins, niveau imposé, objet retiré si interdit.
export function prepareArenaMon(m: StoredMon, rules: Pick<ArenaRules, 'level' | 'items'>): StoredMon {
  const out: StoredMon = structuredClone(m)
  if (rules.level !== 'as-is') out.level = rules.level
  if (!rules.items) delete out.heldItem
  out.currentHp = 9999 // ramené aux PV max par le simulateur (battleSetup.restoreSide)
  delete out.status
  delete out.pp
  return out
}

// Nombre de monstres qui combattent avec une équipe de `size` monstres.
export const pickCount = (rules: Pick<ArenaRules, 'pick'>, size: number): number => Math.max(0, Math.min(rules.pick, size))

// Aperçu d'équipe avant le combat : quand il faut en choisir moins qu'on en apporte, ou si les règles montrent les équipes.
export const needsPreview = (rules: Pick<ArenaRules, 'pick' | 'preview'>, sizes: number[]): boolean =>
  rules.preview || sizes.some((n) => pickCount(rules, n) < n)

// Choix d'un joueur à l'aperçu : `n` numéros différents de son équipe, dans l'ordre (les premiers entrent en tête).
export function cleanOrder(raw: unknown, size: number, n: number): number[] | null {
  if (!Array.isArray(raw) || raw.length !== n) return null
  const seen = new Set<number>()
  for (const i of raw) {
    if (!Number.isInteger(i) || i < 0 || i >= size || seen.has(i)) return null
    seen.add(i)
  }
  return raw as number[]
}

// Équipe pour le combat : les monstres choisis à l'aperçu (sinon les `pick` premiers), dans l'ordre choisi.
export function arenaBattleTeam(team: StoredMon[], rules: Pick<ArenaRules, 'level' | 'items' | 'pick'>, order?: unknown): StoredMon[] {
  const n = pickCount(rules, team.length)
  const idx = cleanOrder(order, team.length, n) ?? team.map((_, i) => i).slice(0, n)
  return idx.map((i) => prepareArenaMon(team[i], rules))
}

// Monstre montré à l'aperçu d'équipe (nom en jeton {{mon:n}} ou surnom : chaque joueur le traduit avec sa ROM).
export interface ArenaPreviewMon {
  name: string
  dexNum: number
  form?: number // lettre de Zarbi
  level: number
  shiny: boolean
  gender?: 'M' | 'F'
}
export type ArenaPreviewResult = { ok: true; teams: ArenaPreviewMon[][] } | { ok: false; side: ArenaSide | null; error: string }

// Vue ou fin, envoyée par le main de l'hôte à son lanceur (vue brute : chaque joueur la traduit avec sa ROM).
export type ArenaUpdate = { id: string } & ({ kind: 'view'; side: ArenaSide; view: BattleView } | { kind: 'end'; winner: ArenaTeam | null; reason: DuelEndReason })
export type ArenaStartResult = { ok: true } | { ok: false; side: ArenaSide | null; error: string }

// ---------- Réseau ----------
export type ArenaBattleMsg =
  | { k: 'go'; id: string; side: ArenaSide; fighters: string[] } // hôte -> combattant : « envoie ton équipe » (fighters : ordre du simulateur)
  | { k: 'watch'; id: string; view: BattleView; fighters: string[] } // hôte -> spectateur : vue du côté gauche, sans menus
  | { k: 'team'; id: string; team: ArenaWireMon[] } // combattant -> hôte
  | { k: 'view'; id: string; view: BattleView } // hôte -> combattant : sa vue du combat
  | { k: 'act'; id: string; action: BattleAction } // combattant -> hôte : son choix
  | { k: 'preview'; id: string; mine: ArenaPreviewMon[]; foe: ArenaPreviewMon[] | null; pick: number } // hôte -> combattant : choisis `pick` monstres
  | { k: 'order'; id: string; order: number[] } // combattant -> hôte : numéros choisis, dans l'ordre
  | { k: 'end'; id: string; winner: string | null; reason: DuelEndReason | 'cancel'; text?: string } // hôte -> tous

const ID_RE = /^[a-z0-9-]{4,40}$/
const REASONS = ['ko', 'forfeit', 'disconnect', 'cancel']

function cleanCtx(v: unknown): LegitContext | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const ctx: LegitContext = {}
  if (typeof o.saveOdds === 'number' && Number.isInteger(o.saveOdds) && o.saveOdds > 0) ctx.saveOdds = o.saveOdds
  if (o.saveCandy === true) ctx.saveCandy = true
  if (o.saveTainted === true) ctx.saveTainted = true
  return ctx
}

export function cleanWire(raw: unknown): ArenaWireMon[] {
  if (!Array.isArray(raw)) return []
  const out: ArenaWireMon[] = []
  for (const e of raw.slice(0, 6)) {
    const o = e && typeof e === 'object' ? (e as Record<string, unknown>) : {}
    const [mon] = cleanTeam([o.mon])
    if (mon) out.push({ mon, ctx: cleanCtx(o.ctx) })
  }
  return out
}

function cleanPreview(raw: unknown): ArenaPreviewMon[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 6).map((e) => {
    const o = e && typeof e === 'object' ? (e as Record<string, unknown>) : {}
    const num = Number(o.dexNum)
    const lvl = Number(o.level)
    return {
      name: String(o.name ?? '?').slice(0, 24),
      dexNum: Number.isInteger(num) && num > 0 && num < 1100 ? num : 0,
      level: Number.isInteger(lvl) && lvl >= 1 && lvl <= 100 ? lvl : 1,
      shiny: o.shiny === true,
      ...(cleanForm(o.form) ? { form: cleanForm(o.form) } : {}),
      ...(o.gender === 'M' || o.gender === 'F' ? { gender: o.gender } : {})
    }
  })
}

const cleanNames = (v: unknown): string[] => (Array.isArray(v) ? v.slice(0, 4).map((n) => String(n ?? '').slice(0, 24)) : [])

function cleanAction(raw: unknown): BattleAction | null {
  const a = (raw ?? {}) as Record<string, unknown>
  if (a.type === 'run') return { type: 'run' }
  if (a.type === 'target' && Number.isInteger(a.index) && (a.index as number) >= -1 && (a.index as number) <= 3) return { type: 'target', index: a.index as number }
  if ((a.type === 'move' || a.type === 'switch') && Number.isInteger(a.index) && (a.index as number) >= 0 && (a.index as number) <= 5) return { type: a.type, index: a.index as number }
  return null
}

export function parseArenaBattle(raw: unknown): ArenaBattleMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (typeof m.id !== 'string' || !ID_RE.test(m.id)) return null
  const id = m.id
  switch (m.k) {
    case 'go':
      return isArenaSide(m.side) ? { k: 'go', id, side: m.side, fighters: cleanNames(m.fighters) } : null
    case 'watch':
      return m.view && typeof m.view === 'object' ? { k: 'watch', id, view: m.view as BattleView, fighters: cleanNames(m.fighters) } : null
    case 'team':
      return { k: 'team', id, team: cleanWire(m.team) }
    case 'view':
      return m.view && typeof m.view === 'object' ? { k: 'view', id, view: m.view as BattleView } : null
    case 'preview': {
      const pick = Number(m.pick)
      if (!Number.isInteger(pick) || pick < 1 || pick > 6) return null
      return { k: 'preview', id, mine: cleanPreview(m.mine), foe: Array.isArray(m.foe) ? cleanPreview(m.foe) : null, pick }
    }
    case 'order':
      return Array.isArray(m.order) && m.order.length <= 6 ? { k: 'order', id, order: m.order.filter((i): i is number => Number.isInteger(i)) } : null
    case 'act': {
      const action = cleanAction(m.action)
      return action ? { k: 'act', id, action } : null
    }
    case 'end':
      if (!REASONS.includes(m.reason as string)) return null
      return {
        k: 'end',
        id,
        winner: typeof m.winner === 'string' ? m.winner.slice(0, 16) : null,
        reason: m.reason as DuelEndReason | 'cancel',
        ...(typeof m.text === 'string' ? { text: m.text.slice(0, 200) } : {})
      }
  }
  return null
}

export function newBattleId(rand: () => number = Math.random): string {
  return `a${Date.now().toString(36)}-${Math.floor(rand() * 0x7fffffff).toString(36)}`
}
