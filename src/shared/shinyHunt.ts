// Mode Shiny Hunt : réglages, chaîne de captures (façon Let's Go), dex Shiny et classement. Logique pure.
import { allies, teamOf, type TeamMap } from './coop/teams'
import { MAX_SPECIES } from './randomizer/options'
import { cleanForm } from './unown'

export type ShinyHuntStyle = 'coop' | 'rival'

export interface ShinyHuntRules {
  style: ShinyHuntStyle // coop : un dex Shiny commun ; rival : chacun (ou chaque équipe) pour soi
  chain: boolean // chaîne de captures : la même espèce capturée à la suite augmente le taux de Shiny
}

export const DEFAULT_SHINY_HUNT: ShinyHuntRules = { style: 'coop', chain: true }

export function cleanShinyHunt(v: unknown): ShinyHuntRules {
  const out = { ...DEFAULT_SHINY_HUNT }
  if (!v || typeof v !== 'object') return out
  const r = v as Record<string, unknown>
  if (r.style === 'coop' || r.style === 'rival') out.style = r.style
  if (typeof r.chain === 'boolean') out.chain = r.chain
  return out
}

export const SHINY_DEX_SIZE = 151 // dex de Kanto
export const KANTO_SHINY_DEX: readonly number[] = Array.from({ length: SHINY_DEX_SIZE }, (_, i) => i + 1)
export const MAX_DEX_NUM = MAX_SPECIES
export const LOG_SIZE = 20

// ---------------------------------------------------------------------------
// Chaîne de captures : paliers de la table Let's Go, appliqués au taux choisi par le joueur.

export interface ChainTier {
  from: number // chaîne minimale du palier
  mult: number // taux de Shiny multiplié par
}

export const CHAIN_TIERS: readonly ChainTier[] = [
  { from: 0, mult: 1 },
  { from: 11, mult: 4 },
  { from: 21, mult: 8 },
  { from: 31, mult: 12 }
]

export function chainTier(count: number): ChainTier {
  let t = CHAIN_TIERS[0]
  for (const x of CHAIN_TIERS) if (count >= x.from) t = x
  return t
}

// Cote « 1 chance sur N » avec la chaîne.
export function chainOdds(odds: number, count: number): number {
  return Math.max(1, Math.round(odds / chainTier(count).mult))
}

export interface Chain {
  species: string // id Showdown de l'espèce chaînée
  count: number
}

// Issue d'un combat sauvage pour la chaîne.
// caught = capturé ; ko = sauvage mis K.O. ; fled = le sauvage a fui ; ran = le joueur a fui ; lost = défaite.
export type ChainOutcome = 'caught' | 'ko' | 'fled' | 'ran' | 'lost'

// Règle Let's Go : capturer une AUTRE espèce repart à 1 ; fuite ou K.O. de l'espèce chaînée, ou défaite, casse la chaîne.
// Fuir (soi-même) ou battre une autre espèce ne change rien.
export function nextChain(chain: Chain | null, outcome: ChainOutcome, species: string): Chain | null {
  const same = !!chain && chain.species === species
  switch (outcome) {
    case 'caught':
      return same ? { species, count: chain!.count + 1 } : { species, count: 1 }
    case 'ko':
    case 'fled':
      return same ? null : chain
    case 'lost':
      return null
    default:
      return chain
  }
}

// ---------------------------------------------------------------------------
// Dex Shiny dans la sauvegarde.

export interface ShinyLogEntry {
  dex: number
  form?: number // lettre de Zarbi
  level: number
  at: number
}

export interface ShinyHuntSave {
  dex: number[] // espèces (numéro national) obtenues Shiny, pour toujours
  total: number // nombre de Shiny capturés (doublons compris)
  log: ShinyLogEntry[] // dernières captures Shiny, la plus récente à la fin
  chain: Chain | null
}

export const emptyShinyHunt = (): ShinyHuntSave => ({ dex: [], total: 0, log: [], chain: null })

const isDex = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_DEX_NUM

export function cleanLog(v: unknown): ShinyLogEntry[] {
  if (!Array.isArray(v)) return []
  const out: ShinyLogEntry[] = []
  for (const e of v.slice(-LOG_SIZE)) {
    if (!e || typeof e !== 'object') continue
    const r = e as Record<string, unknown>
    const level = typeof r.level === 'number' && Number.isInteger(r.level) && r.level >= 1 && r.level <= 100 ? r.level : null
    const at = typeof r.at === 'number' && Number.isFinite(r.at) && r.at >= 0 ? Math.round(r.at) : null
    if (isDex(r.dex) && level !== null && at !== null) out.push({ dex: r.dex, level, at, ...(cleanForm(r.form) ? { form: cleanForm(r.form) } : {}) })
  }
  return out
}

export function cleanDexList(v: unknown): number[] {
  return Array.isArray(v) ? [...new Set(v.filter(isDex))].slice(0, MAX_DEX_NUM) : []
}

export function cleanShinyHuntSave(v: unknown): ShinyHuntSave {
  if (!v || typeof v !== 'object') return emptyShinyHunt()
  const r = v as Record<string, unknown>
  const c = r.chain as Record<string, unknown> | null | undefined
  const chain =
    c && typeof c.species === 'string' && c.species.length <= 40 && typeof c.count === 'number' && Number.isInteger(c.count) && c.count > 0
      ? { species: c.species, count: Math.min(9999, c.count) }
      : null
  const total = typeof r.total === 'number' && Number.isInteger(r.total) && r.total >= 0 ? r.total : 0
  return { dex: cleanDexList(r.dex), total, log: cleanLog(r.log), chain }
}

// Note un Shiny capturé (log = true) ou obtenu par évolution (log = false : dex seulement).
export function recordShiny(s: ShinyHuntSave, dex: number, level: number, at: number, log = true, form?: number): ShinyHuntSave {
  if (!isDex(dex)) return s
  const out: ShinyHuntSave = { ...s, dex: s.dex.includes(dex) ? s.dex : [...s.dex, dex] }
  if (log) {
    out.total = s.total + 1
    out.log = [...s.log, { dex, level, at, ...(form ? { form } : {}) }].slice(-LOG_SIZE)
  }
  return out
}

// Ce que l'onglet Shiny lit dans la sauvegarde (IPC shinyhunt:get).
export interface ShinyHuntView {
  rules: ShinyHuntRules | null // null = pas en mode Shiny Hunt
  dex: number[]
  total: number
  log: ShinyLogEntry[]
  chain: { species: string; dex: number; count: number; odds: number } | null // odds = cote actuelle pour cette espèce
}

// ---------------------------------------------------------------------------
// Tableau des scores (onglet Shiny en jeu).

export interface HunterInfo {
  name: string
  dex: number[]
  total: number
  log: ShinyLogEntry[]
}

// Espèces à chasser (numéros nationaux) : dex régional de la ROM jouée (151 à Kanto, 202 à Hoenn).
const inRange = (dex: number[], list: readonly number[]): number[] => [...new Set(dex.filter((n) => list.includes(n)))]

export interface ScoreEntry {
  label: string // nom du joueur, ou de l'équipe (team > 0)
  team: number // 0 = joueur seul
  members: string[]
  caught: number // espèces Shiny distinctes
  total: number // captures Shiny
  missing: number
}

// Rival : classement des joueurs, ou des équipes si teams est donné (un joueur sans équipe reste seul).
export function ranking(players: HunterInfo[], teams: TeamMap | undefined, teamName: (t: number) => string, hunt: readonly number[] = KANTO_SHINY_DEX): ScoreEntry[] {
  const groups = new Map<string, { team: number; members: HunterInfo[] }>()
  for (const p of players) {
    const t = teams ? teamOf(teams, p.name) : 0
    const k = t > 0 ? `t${t}` : `p${p.name}`
    const g = groups.get(k) ?? { team: t, members: [] }
    g.members.push(p)
    groups.set(k, g)
  }
  const out: ScoreEntry[] = []
  for (const g of groups.values()) {
    const caught = inRange(g.members.flatMap((m) => m.dex), hunt).length
    out.push({
      label: g.team > 0 ? teamName(g.team) : g.members[0].name,
      team: g.team,
      members: g.members.map((m) => m.name),
      caught,
      total: g.members.reduce((a, m) => a + m.total, 0),
      missing: hunt.length - caught
    })
  }
  return out.sort((a, b) => b.caught - a.caught || b.total - a.total || a.label.localeCompare(b.label))
}

// Espèces surlignées dans le dex : coop = celles de tout le monde ; rival = les miennes (et celles de mes alliés).
export function ownedDex(players: HunterInfo[], style: ShinyHuntStyle, me: string, teams?: TeamMap): Set<number> {
  const keep = players.filter((p) => style === 'coop' || p.name === me || allies(teams, me, p.name))
  return new Set(keep.flatMap((p) => p.dex))
}

// Coop : résumé commun.
export function coopSummary(players: HunterInfo[], hunt: readonly number[] = KANTO_SHINY_DEX): { caught: number; missing: number; total: number } {
  const caught = inRange(players.flatMap((p) => p.dex), hunt).length
  return { caught, missing: hunt.length - caught, total: players.reduce((a, p) => a + p.total, 0) }
}

// Historique commun : captures de tous les joueurs, la plus récente en premier.
export function mergedLog(players: HunterInfo[], limit = LOG_SIZE): (ShinyLogEntry & { name: string })[] {
  return players
    .flatMap((p) => p.log.map((e) => ({ ...e, name: p.name })))
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
}

// Message réseau « mon dex Shiny » (reçu d'un autre joueur : non fiable). reply = réponds-moi avec le tien.
export interface ShinyNetMsg {
  type: 'shiny'
  dex: number[]
  total: number
  log: ShinyLogEntry[]
  reply?: boolean
}

export function cleanShinyMsg(raw: unknown): Omit<ShinyNetMsg, 'type'> | null {
  if (!raw || typeof raw !== 'object' || (raw as { type?: unknown }).type !== 'shiny') return null
  const r = raw as Record<string, unknown>
  const total = typeof r.total === 'number' && Number.isInteger(r.total) && r.total >= 0 && r.total <= 1e6 ? r.total : 0
  return { dex: cleanDexList(r.dex), total, log: cleanLog(r.log), reply: r.reply === true }
}
