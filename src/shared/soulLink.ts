// Soul Link (option du Nuzlocke, coop) : les captures d'une même zone sont liées entre joueurs.
// L'un meurt -> les autres aussi ; l'un va au PC (ou revient dans l'équipe) -> les autres aussi ;
// zone ratée chez un joueur -> la capture liée des autres meurt. Logique pure, sans réseau ni sauvegarde.

// Ce qu'un joueur sait de sa capture dans une zone (clé de zone du Nuzlocke).
export interface LinkEntry {
  label: string // nom de la zone
  species: string // espèce (identifiant Showdown) ; '' si zone ratée
  name: string // surnom ou nom de l'espèce, pour les messages
  loc: 'party' | 'pc'
  locAt: number // date du dernier passage équipe <-> PC
  diedAt?: number // date de la mort (ou de la zone ratée)
  revivedAt?: number // date de la dernière seconde chance
  failed?: true // 1re rencontre ratée : aucune capture dans cette zone
}
export type LinkTable = Record<string, LinkEntry> // zone -> entrée

export interface SoulLinkSave {
  mine: LinkTable
  partners: Record<string, LinkTable> // joueur (minuscules) -> sa table, gardée même hors ligne
}

export interface SoulLinkMsg {
  type: 'soullink'
  table: LinkTable
  reply?: true // demande à l'autre de renvoyer la sienne
}

export const isDeadEntry = (e: LinkEntry): boolean => (e.diedAt ?? 0) > (e.revivedAt ?? 0)

const MAX_ZONES = 400
const str = (v: unknown, max = 40): string => (typeof v === 'string' ? v.slice(0, max) : '')
const time = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined)

export function cleanEntry(v: unknown): LinkEntry | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const e: LinkEntry = { label: str(r.label), species: str(r.species), name: str(r.name, 20), loc: r.loc === 'pc' ? 'pc' : 'party', locAt: time(r.locAt) ?? 0 }
  const d = time(r.diedAt)
  const rv = time(r.revivedAt)
  if (d) e.diedAt = d
  if (rv) e.revivedAt = rv
  if (r.failed === true) e.failed = true
  return e
}

export function cleanTable(v: unknown): LinkTable {
  const out: LinkTable = {}
  if (!v || typeof v !== 'object') return out
  for (const [k, e] of Object.entries(v as Record<string, unknown>).slice(0, MAX_ZONES)) {
    const c = cleanEntry(e)
    if (c && k.length <= 40) out[k] = c
  }
  return out
}

export function cleanSoulLinkSave(v: unknown): SoulLinkSave {
  const out: SoulLinkSave = { mine: {}, partners: {} }
  if (!v || typeof v !== 'object') return out
  const r = v as Record<string, unknown>
  out.mine = cleanTable(r.mine)
  if (r.partners && typeof r.partners === 'object') {
    for (const [who, t] of Object.entries(r.partners as Record<string, unknown>).slice(0, 8)) out.partners[who.slice(0, 40)] = cleanTable(t)
  }
  return out
}

export function cleanSoulLinkMsg(v: unknown): SoulLinkMsg | null {
  if (!v || typeof v !== 'object' || (v as { type?: unknown }).type !== 'soullink') return null
  const r = v as Record<string, unknown>
  return { type: 'soullink', table: cleanTable(r.table), ...(r.reply === true ? { reply: true as const } : {}) }
}

export interface Linked {
  who: string
  entry: LinkEntry
}

// Captures des autres joueurs dans cette zone.
export function partnersOf(s: SoulLinkSave, zone: string): Linked[] {
  const out: Linked[] = []
  for (const [who, t] of Object.entries(s.partners)) if (t[zone]) out.push({ who, entry: t[zone] })
  return out
}

// Un partenaire a déjà perdu (mort ou zone ratée) sa capture de cette zone : la mienne mourrait aussitôt.
export function zoneBlocked(s: SoulLinkSave, zone: string): Linked | null {
  return partnersOf(s, zone).find((p) => isDeadEntry(p.entry)) ?? null
}

export type LinkAction =
  | { kind: 'die'; zone: string; at: number; cause: Linked } // un lié est mort (ou zone ratée) : le mien meurt
  | { kind: 'revive'; zone: string; at: number; cause: Linked } // un lié a eu une seconde chance : le mien revit
  | { kind: 'move'; zone: string; loc: 'party' | 'pc'; at: number; cause: Linked } // un lié a changé de place

// Ce que les captures liées imposent aux miennes. Idempotent : une action appliquée recopie la date
// du partenaire dans mon entrée, elle ne revient donc pas.
export function linkActions(s: SoulLinkSave): LinkAction[] {
  const out: LinkAction[] = []
  for (const [zone, mine] of Object.entries(s.mine)) {
    if (mine.failed) continue // pas de capture chez moi dans cette zone
    const ps = partnersOf(s, zone)
    if (ps.length === 0) continue // lien en attente
    const died = ps.reduce<Linked | null>((b, p) => ((p.entry.diedAt ?? 0) > (b?.entry.diedAt ?? 0) ? p : b), null)
    const revived = ps.reduce<Linked | null>((b, p) => ((p.entry.revivedAt ?? 0) > (b?.entry.revivedAt ?? 0) ? p : b), null)
    const diedAt = Math.max(mine.diedAt ?? 0, died?.entry.diedAt ?? 0)
    const revivedAt = Math.max(mine.revivedAt ?? 0, revived?.entry.revivedAt ?? 0)
    const groupDead = diedAt > revivedAt
    if (groupDead && !isDeadEntry(mine) && died) {
      out.push({ kind: 'die', zone, at: diedAt, cause: died })
      continue
    }
    if (!groupDead && isDeadEntry(mine) && revived && (revived.entry.revivedAt ?? 0) > (mine.diedAt ?? 0)) {
      out.push({ kind: 'revive', zone, at: revivedAt, cause: revived })
      continue
    }
    if (groupDead) continue
    const moved = ps.filter((p) => !isDeadEntry(p.entry) && !p.entry.failed).reduce<Linked | null>((b, p) => (p.entry.locAt > (b?.entry.locAt ?? 0) ? p : b), null)
    if (moved && moved.entry.locAt > mine.locAt && moved.entry.loc !== mine.loc) out.push({ kind: 'move', zone, loc: moved.entry.loc, at: moved.entry.locAt, cause: moved })
  }
  return out
}
