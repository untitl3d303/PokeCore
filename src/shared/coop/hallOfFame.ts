// Panthéon coop : quand un joueur du salon bat la Ligue pour la 1re fois, son équipe et son temps de jeu s'affichent chez tous.
// Mode Équipes : une équipe n'entre au Panthéon que quand tous ses membres ont battu la Ligue (petit message avant).
import { normalizeUsername } from './netProtocol'
import { teamOf, type TeamMap } from './teams'
import { cleanForm } from '../unown'

export interface HofMon {
  dex: number
  form?: number // lettre de Zarbi
  shiny: boolean
  name: string // surnom (ou nom de l'espèce)
  level: number
}
export interface HofEntry {
  player: string // nom affiché du joueur
  playSeconds: number // temps de jeu au moment de la victoire
  at: number // date de la victoire (ms)
  team: HofMon[] // 6 au plus
}
// live = la victoire vient d'avoir lieu (ouvre le pop-up) ; sinon simple partage (pour compléter une équipe plus tard).
export interface HofNetMsg {
  type: 'hof'
  entry: HofEntry
  live?: boolean
  reply?: boolean
}

export type HofPopup =
  | { kind: 'solo'; entries: HofEntry[] }
  | { kind: 'team'; team: number; entries: HofEntry[] }
  | { kind: 'wait'; entry: HofEntry; missing: string[] } // équipe incomplète : petit message

const int = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null)
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')

// Le réseau n'est pas fiable : on ne garde que des valeurs plausibles.
export function cleanHofEntry(raw: unknown): HofEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const playSeconds = int(r.playSeconds, 0, 1e8)
  const at = int(r.at, 0, 1e14)
  const player = str(r.player, 24).trim()
  if (playSeconds === null || at === null || !player || !Array.isArray(r.team)) return null
  const team: HofMon[] = []
  for (const m of r.team.slice(0, 6)) {
    if (!m || typeof m !== 'object') continue
    const o = m as Record<string, unknown>
    const dex = int(o.dex, 0, 2000)
    const level = int(o.level, 1, 100)
    if (dex === null || level === null) continue
    team.push({ dex, form: cleanForm(o.form), level, shiny: o.shiny === true, name: str(o.name, 16) })
  }
  return { player, playSeconds, at, team }
}

export function cleanHofMsg(raw: unknown): Omit<HofNetMsg, 'type'> | null {
  if (!raw || typeof raw !== 'object' || (raw as { type?: unknown }).type !== 'hof') return null
  const r = raw as Record<string, unknown>
  const entry = cleanHofEntry(r.entry)
  return entry ? { entry, live: r.live === true, reply: r.reply === true } : null
}

// Pop-up à ouvrir quand `who` vient de battre la Ligue. entries : victoires connues (clé = nom normalisé).
// Sans mode Équipes (ou joueur sans équipe) : son équipe seule. Sinon : toute l'équipe si chacun a gagné, un petit message avant.
export function hofPopupFor(who: string, entries: Record<string, HofEntry>, teams: TeamMap | undefined, teamMode: boolean): HofPopup | null {
  const key = normalizeUsername(who)
  const mine = entries[key]
  if (!mine) return null
  const team = teamMode ? teamOf(teams, key) : 0
  if (team === 0) return { kind: 'solo', entries: [mine] }
  const members = Object.keys(teams ?? {}).filter((n) => teams?.[n] === team)
  const missing = members.filter((n) => !entries[n])
  if (missing.length > 0) return { kind: 'wait', entry: mine, missing }
  return { kind: 'team', team, entries: members.map((n) => entries[n]).sort((a, b) => a.at - b.at) }
}

// 12:34:56 (heures sans limite)
export function formatPlayTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const p2 = (n: number): string => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`
}
