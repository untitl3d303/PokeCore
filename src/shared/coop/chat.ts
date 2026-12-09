// Chat coop : salon (tout le monde) ou équipe (alliés). Messages texte, annonces de capture, fiches de monstre.
// Rien de la ROM ne voyage : espèce, attaques et objet partent en numéros, chacun les traduit avec SA ROM.
import type { Stats } from '../mon'

export type ChatChannel = 'all' | 'team'

// Fiche d'un monstre partagée par glisser-déposer (aperçu IV, talent, nature, attaques…).
export interface MonCard {
  nickname?: string // surnom donné par le joueur (absent = nom de l'espèce)
  dex: number
  level: number
  shiny: boolean
  gender: 'M' | 'F' | 'N'
  types: string[]
  nature: string
  ability: string
  heldItem?: number // numéro d'objet
  ivs: Stats
  stats: Stats
  moves: number[] // numéros d'attaques
  hiddenPower?: string
  metLocation?: string
}

export type ChatMsg =
  | { kind: 'text'; channel: ChatChannel; text: string }
  | { kind: 'capture'; channel: ChatChannel; dex: number; level: number; shiny: boolean }
  | { kind: 'mon'; channel: ChatChannel; mon: MonCard }
  | { kind: 'notice'; channel: ChatChannel; text: string } // ligne du jeu (« X a rejoint ») : locale, jamais reçue du réseau

export const CHAT_MAX = 200
export const CHAT_HISTORY = 80

const str = (v: unknown, max: number): string =>
  String(typeof v === 'string' || typeof v === 'number' ? v : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .slice(0, max)
const num = (v: unknown, min: number, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : min)
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const

function cleanStats(v: unknown, max: number): Stats {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const out = {} as Stats
  for (const k of STAT_KEYS) out[k] = num(r[k], 0, max)
  return out
}

export function cleanMonCard(v: unknown): MonCard | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const dex = num(r.dex, 0, 1000)
  if (!dex) return null
  const nickname = str(r.nickname, 12)
  return {
    ...(nickname ? { nickname } : {}),
    dex,
    level: num(r.level, 1, 100),
    shiny: r.shiny === true,
    gender: r.gender === 'M' || r.gender === 'F' ? r.gender : 'N',
    types: (Array.isArray(r.types) ? r.types : []).slice(0, 2).map((t) => str(t, 12)),
    nature: str(r.nature, 16),
    ability: str(r.ability, 24),
    ...(r.heldItem ? { heldItem: num(r.heldItem, 0, 2000) } : {}),
    ivs: cleanStats(r.ivs, 31),
    stats: cleanStats(r.stats, 999),
    moves: (Array.isArray(r.moves) ? r.moves : []).slice(0, 4).map((m) => num(m, 0, 2000)).filter((m) => m > 0),
    ...(r.hiddenPower ? { hiddenPower: str(r.hiddenPower, 24) } : {}),
    ...(r.metLocation ? { metLocation: str(r.metLocation, 32) } : {})
  }
}

// Vérifie un message reçu du réseau (null = rejeté).
export function cleanChatMsg(v: unknown): ChatMsg | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const channel: ChatChannel = r.channel === 'team' ? 'team' : 'all'
  if (r.kind === 'text') {
    const text = str(r.text, CHAT_MAX).trim()
    return text ? { kind: 'text', channel, text } : null
  }
  if (r.kind === 'capture') {
    const dex = num(r.dex, 0, 1000)
    return dex ? { kind: 'capture', channel, dex, level: num(r.level, 1, 100), shiny: r.shiny === true } : null
  }
  if (r.kind === 'mon') {
    const mon = cleanMonCard(r.mon)
    return mon ? { kind: 'mon', channel, mon } : null
  }
  return null
}

// Fiche à partir de la vue Équipe (TeamMonView) : seuls les champs utiles voyagent.
export function monCardFrom(m: {
  name: string
  species: string
  dex: number
  level: number
  shiny: boolean
  gender: 'M' | 'F' | 'N'
  types: string[]
  nature: string
  ability: string
  heldItemNum?: number
  ivs: Stats
  stats: Stats
  moves: { num?: number }[]
  hiddenPower?: { type: string; power: number }
  metLocation?: string
}): MonCard {
  return {
    ...(m.name !== m.species ? { nickname: m.name.slice(0, 12) } : {}),
    dex: m.dex,
    level: m.level,
    shiny: m.shiny,
    gender: m.gender,
    types: m.types,
    nature: m.nature,
    ability: m.ability,
    ...(m.heldItemNum ? { heldItem: m.heldItemNum } : {}),
    ivs: m.ivs,
    stats: m.stats,
    moves: m.moves.map((x) => x.num ?? 0).filter((n) => n > 0),
    ...(m.hiddenPower ? { hiddenPower: `${m.hiddenPower.type} ${m.hiddenPower.power}` } : {}),
    ...(m.metLocation ? { metLocation: m.metLocation } : {})
  }
}

// Qui reçoit un message : tout le salon, ou seulement les alliés (canal équipe / annonce de capture en mode Équipes).
export function chatTargets(msg: ChatMsg, others: string[], isAlly: (n: string) => boolean, teamMode: boolean): string[] {
  const alliesOnly = msg.channel === 'team' || (msg.kind === 'capture' && teamMode)
  return alliesOnly ? others.filter(isAlly) : others
}
