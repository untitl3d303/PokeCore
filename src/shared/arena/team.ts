// Équipes de l'Arène : monstres « capturés » (pris dans le PC général, rien ne bouge) ou « build »
// (créés dans l'éditeur façon Showdown, gardés dans arenaTeams.json). Pur : aussi utilisé par le lanceur.
// Les noms (espèce, attaques, objet, talent, nature) sont ceux du simulateur, en anglais : le texte
// importé/exporté est donc compatible avec Showdown.
import { STAT_IDS, type StatId, type Stats } from '../mon'

export interface ArenaSet {
  species: string
  name?: string // surnom
  level: number
  gender?: 'M' | 'F'
  item?: string
  ability: string
  nature: string
  evs: Stats
  ivs: Stats
  moves: string[] // 1 à 4
  shiny?: boolean // cosmétique (la règle « légitimes seulement » ne vise que les capturés)
}

export interface ArenaBuildTeam {
  id: string
  name: string
  sets: ArenaSet[]
}

// Équipe choisie par le joueur pour l'arène en cours (gardée chez lui, jamais dans l'état de la salle).
export type ArenaPick = { kind: 'caught'; uids: string[] } | { kind: 'build'; teamId: string }
// Vérification demandée au main : une équipe choisie, ou les fiches en cours d'édition (pas encore enregistrées).
export type ArenaCheckReq = ArenaPick | { kind: 'sets'; sets: ArenaSet[] }

export const MAX_TEAMS = 50
const zero = (): Stats => ({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 })
const full = (): Stats => ({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 })

export function emptySet(species = ''): ArenaSet {
  return { species, level: 50, ability: '', nature: 'Hardy', evs: zero(), ivs: full(), moves: [] }
}

const str = (v: unknown, max = 40): string => (typeof v === 'string' ? v.slice(0, max).trim() : '')
const int = (v: unknown, min: number, max: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : d
function stats(v: unknown, max: number, d: number): Stats {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const out = zero()
  for (const k of STAT_IDS) out[k] = int(o[k], 0, max, d)
  return out
}

// Garde seulement des valeurs valides (fichier relu, texte importé). La légalité est vérifiée à part (main).
export function cleanSet(v: unknown): ArenaSet {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const set: ArenaSet = {
    species: str(o.species),
    level: int(o.level, 1, 100, 50),
    ability: str(o.ability),
    nature: str(o.nature) || 'Hardy',
    evs: stats(o.evs, 255, 0),
    ivs: stats(o.ivs, 31, 31),
    moves: Array.isArray(o.moves) ? o.moves.map((m) => str(m)).filter(Boolean).slice(0, 4) : []
  }
  const name = str(o.name, 12)
  if (name) set.name = name
  if (o.gender === 'M' || o.gender === 'F') set.gender = o.gender
  const item = str(o.item)
  if (item) set.item = item
  if (o.shiny === true) set.shiny = true
  return set
}

export function cleanTeams(v: unknown): ArenaBuildTeam[] {
  const list = Array.isArray(v) ? v : []
  const out: ArenaBuildTeam[] = []
  for (const t of list.slice(0, MAX_TEAMS)) {
    const o = t && typeof t === 'object' ? (t as Record<string, unknown>) : {}
    const id = str(o.id, 24)
    if (!id || out.some((x) => x.id === id)) continue
    out.push({ id, name: str(o.name, 30) || '?', sets: Array.isArray(o.sets) ? o.sets.slice(0, 6).map(cleanSet) : [] })
  }
  return out
}

// ---------- Texte Showdown ----------
const STAT_TXT: Record<StatId, string> = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' }

function statLine(label: string, s: Stats, skip: number): string | null {
  const parts = STAT_IDS.filter((k) => s[k] !== skip).map((k) => `${s[k]} ${STAT_TXT[k]}`)
  return parts.length > 0 ? `${label}: ${parts.join(' / ')}` : null
}

export function exportSet(s: ArenaSet): string {
  let head = s.name && s.name !== s.species ? `${s.name} (${s.species})` : s.species
  if (s.gender) head += ` (${s.gender})`
  if (s.item) head += ` @ ${s.item}`
  const lines = [head]
  if (s.ability) lines.push(`Ability: ${s.ability}`)
  if (s.level !== 100) lines.push(`Level: ${s.level}`)
  if (s.shiny) lines.push('Shiny: Yes')
  const ev = statLine('EVs', s.evs, 0)
  if (ev) lines.push(ev)
  if (s.nature) lines.push(`${s.nature} Nature`)
  const iv = statLine('IVs', s.ivs, 31)
  if (iv) lines.push(iv)
  for (const m of s.moves) lines.push(`- ${m}`)
  return lines.join('\n')
}

export const exportTeam = (sets: ArenaSet[]): string => sets.map(exportSet).join('\n\n') + '\n'

function parseStats(txt: string, base: Stats): Stats {
  const out = { ...base }
  for (const part of txt.split('/')) {
    const m = /^\s*(\d+)\s+(\w+)\s*$/.exec(part)
    if (!m) continue
    const k = STAT_IDS.find((id) => STAT_TXT[id].toLowerCase() === m[2].toLowerCase())
    if (k) out[k] = Number(m[1])
  }
  return out
}

function parseHead(line: string, set: ArenaSet): void {
  let head = line
  const at = head.lastIndexOf(' @ ')
  if (at >= 0) {
    set.item = head.slice(at + 3).trim()
    head = head.slice(0, at)
  }
  head = head.trim()
  const g = /\s\((M|F)\)$/.exec(head)
  if (g) {
    set.gender = g[1] as 'M' | 'F'
    head = head.slice(0, g.index).trim()
  }
  const nick = /^(.*\S)\s+\(([^()]+)\)$/.exec(head)
  if (nick) {
    set.name = nick[1]
    set.species = nick[2].trim()
  } else set.species = head
}

// Lit un texte Showdown (une ou plusieurs fiches séparées par une ligne vide). 6 fiches au plus.
export function importTeam(text: string): ArenaSet[] {
  const out: ArenaSet[] = []
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('===')))
  for (const lines of blocks) {
    if (lines.length === 0 || out.length >= 6) continue
    const set = emptySet()
    set.level = 100
    parseHead(lines[0], set)
    for (const l of lines.slice(1)) {
      if (l.startsWith('-')) set.moves.push(l.slice(1).trim().replace(/\s*\[[^\]]*\]$/, ''))
      else if (/^Ability:/i.test(l)) set.ability = l.slice(8).trim()
      else if (/^Level:/i.test(l)) set.level = Number(l.slice(6)) || 100
      else if (/^Shiny:/i.test(l)) set.shiny = /yes/i.test(l)
      else if (/^EVs:/i.test(l)) set.evs = parseStats(l.slice(4), set.evs)
      else if (/^IVs:/i.test(l)) set.ivs = parseStats(l.slice(4), set.ivs)
      else if (/ Nature$/i.test(l)) set.nature = l.slice(0, -7).trim()
    }
    if (set.species) out.push(cleanSet(set))
  }
  return out
}

// ---------- Ce que le main renvoie au lanceur ----------
export interface ArenaCaughtMon {
  uid: string
  name: string
  species: string
  dex: number
  gen: number
  level: number
  shiny: boolean
  trainer: string // dresseur de la sauvegarde d'origine
  orphan: boolean // sauvegarde supprimée
  dead: boolean // mort (Nuzlocke) ou capturé pour une CS : ne combat pas
  legit: string[] // raisons pour lesquelles il n'est pas légitime (vide = légitime)
}

export interface ArenaCatalog {
  gen: number // génération des règles
  species: { id: string; name: string; num: number }[] // id = nom du simulateur
  items: { id: string; name: string }[] // id = nom du simulateur ; vide = objets interdits
  natures: { id: string; name: string; plus: string | null; minus: string | null }[]
}

export interface ArenaLearn {
  moves: { id: string; name: string; type: string; power: number; cat: string }[]
  abilities: { id: string; name: string }[] // id = nom du simulateur, name = nom de la ROM
  genders: ('M' | 'F' | 'N')[]
}

export interface ArenaTeamMon {
  name: string
  dex: number
  level: number
  shiny: boolean
  forme?: string
  female?: boolean
}

export interface ArenaCheck {
  mons: ArenaTeamMon[]
  problems: { mon: string; why: string }[] // vide = équipe acceptée
}
