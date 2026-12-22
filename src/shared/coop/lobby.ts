// Salon d'attente coop : machine à états pure, messages sérialisables (JSON).
import { tr } from '../lang/tr'
import type { Region } from '../game'
import { cleanRulesPatch, DEFAULT_RULES, type GameRules } from '../rules'
import { clampRandom, cleanOwnedGens, lobbyGenCap, ownedGens } from '../randomizer/gens'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const MAX_TEAMS = 4
export const TEAM_SIZE = 2
export const MAX_NAME_LENGTH = 16

// Réglages du salon = règles de la partie (même menu qu en solo).
export type LobbySettings = GameRules

export interface StartPosition {
  group: number
  map: number
  x: number
  y: number
}

// Position de départ commune (chambre du joueur, à vérifier : carte 4-1 case 6,6).
export const DEFAULT_START: StartPosition = { group: 4, map: 1, x: 6, y: 6 }

export interface LobbyPlayer {
  id: string
  name: string
  ready: boolean
  team: number // équipe 1-4 (0 = aucune) ; utilisée si settings.teams
  gens?: number[] // générations dont ses ROM donnent les images (absent = ancienne version : 1 à 3)
}

export type LobbyError =
  | 'name-taken'
  | 'name-invalid'
  | 'full'
  | 'not-host'
  | 'not-ready'
  | 'too-few'
  | 'unknown-player'
  | 'already-joined'
  | 'already-started'
  | 'banned'
  | 'not-member'
  | 'missing-players'
  | 'cannot-kick'
  | 'team-full'

export interface LobbyState {
  phase: 'waiting' | 'started'
  hostId: string // '' si le salon est vide
  capacity: number
  settings: LobbySettings
  players: LobbyPlayer[]
  start: StartPosition // position de départ unique, la même pour tous
  groupId: string // sauvegarde multi ('' = salon libre)
  region?: Region // région de la partie, la même pour tous (absente = Kanto)
  required: string[] // noms des joueurs de la sauvegarde multi : tous doivent être là pour lancer ([] = libre)
  banned: string[] // noms exclus : ne peuvent plus rejoindre
  lastError: LobbyError | null
}

export type LobbyMessage =
  | { type: 'join'; id: string; name: string; gens?: unknown }
  | { type: 'gens'; id: string; gens: unknown } // mes ROM ont changé (ou premier envoi de l'hôte)
  | { type: 'leave'; id: string }
  | { type: 'ready'; id: string; ready: boolean }
  | { type: 'settings'; id: string; settings: Partial<LobbySettings> }
  | { type: 'capacity'; id: string; capacity: number }
  | { type: 'region'; id: string; region: Region } // hôte : région d'une partie jamais lancée
  | { type: 'launch'; id: string; force?: boolean; keepRandom?: boolean } // force : sauvegarde déjà lancée, on part sans les absents ; keepRandom : Random déjà figé
  | { type: 'kick'; id: string; target: string }
  | { type: 'team'; id: string; target: string; team: number } // un joueur choisit son équipe (l'hôte peut placer les autres)
  | { type: 'shuffle-teams'; id: string; seed: number } // hôte : équipes au hasard

export const DEFAULT_SETTINGS: LobbySettings = { ...DEFAULT_RULES, mode: 'classic', levelCap: true } // Soul Link = règles Nuzlocke (mort au K.O.) : à choisir exprès

function clampCapacity(n: number): number {
  return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(n) || MIN_PLAYERS))
}

export function cleanName(name: string): string {
  return String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH)
}

function nameKey(n: string): string {
  return n.toLocaleLowerCase('fr')
}

export function createLobby(
  hostId: string,
  hostName: string,
  settings: Partial<LobbySettings> = {},
  capacity = MAX_PLAYERS,
  start: StartPosition = DEFAULT_START,
  group: { groupId?: string; required?: string[]; banned?: string[]; region?: Region } = {}
): LobbyState {
  return {
    phase: 'waiting',
    hostId,
    capacity: clampCapacity(capacity),
    settings: { ...DEFAULT_SETTINGS, ...cleanRulesPatch(settings) },
    players: [{ id: hostId, name: cleanName(hostName) || tr('Hôte', 'Host'), ready: false, team: 0, gens: ownedGens(3) }],
    start: { ...start },
    groupId: group.groupId ?? '',
    region: group.region ?? 'kanto',
    required: [...(group.required ?? [])],
    banned: [...(group.banned ?? [])],
    lastError: null
  }
}

function fail(s: LobbyState, e: LobbyError): LobbyState {
  return { ...s, lastError: e }
}

export function allReady(s: LobbyState): boolean {
  return s.players.length > 0 && s.players.every((p) => p.ready)
}

// Joueurs de la sauvegarde multi qui ne sont pas (ou plus) dans le salon.
export function missingPlayers(s: LobbyState): string[] {
  return s.required.filter((r) => !s.players.some((p) => nameKey(p.name) === nameKey(r)))
}

export function canLaunch(s: LobbyState): boolean {
  return s.phase === 'waiting' && s.players.length >= MIN_PLAYERS && missingPlayers(s).length === 0 && allReady(s)
}

// Sauvegarde déjà lancée : on peut repartir sans les absents (même seul), ils reviendront en cours de partie.
export function canLaunchWithout(s: LobbyState): boolean {
  return s.phase === 'waiting' && s.required.length > 0 && missingPlayers(s).length > 0 && allReady(s)
}

// Partie pas encore commencée : si l'arrivée ou les ROM d'un joueur changent les générations possibles, on reconfirme.
function recount(before: LobbyState, after: LobbyState): LobbyState {
  const r = after.settings.random
  if (after.required.length > 0 || !r) return after
  const gens = (s: LobbyState): string => clampRandom(r, lobbyGenCap(s.players)).gens.join()
  return gens(before) === gens(after) ? after : { ...after, players: after.players.map((p) => ({ ...p, ready: false })) }
}

// Nouvel état après un message ; en cas de refus, seul lastError change.
export function reduce(state: LobbyState, msg: LobbyMessage): LobbyState {
  const s: LobbyState = { ...state, lastError: null }
  if (s.phase === 'started' && msg.type !== 'leave') return fail(s, 'already-started')
  switch (msg.type) {
    case 'join': {
      const name = cleanName(msg.name)
      if (!name) return fail(s, 'name-invalid')
      if (s.banned.some((b) => nameKey(b) === nameKey(name))) return fail(s, 'banned')
      if (s.required.length > 0 && !s.required.some((r) => nameKey(r) === nameKey(name))) return fail(s, 'not-member')
      if (s.players.some((p) => p.id === msg.id)) return fail(s, 'already-joined')
      if (s.players.length >= s.capacity) return fail(s, 'full')
      if (s.players.some((p) => nameKey(p.name) === nameKey(name))) return fail(s, 'name-taken')
      return recount(s, { ...s, players: [...s.players, { id: msg.id, name, ready: false, team: 0, gens: cleanOwnedGens(msg.gens) }] })
    }
    case 'gens': {
      if (!s.players.some((p) => p.id === msg.id)) return fail(s, 'unknown-player')
      return recount(s, { ...s, players: s.players.map((p) => (p.id === msg.id ? { ...p, gens: cleanOwnedGens(msg.gens) } : p)) })
    }
    case 'leave': {
      if (!s.players.some((p) => p.id === msg.id)) return fail(s, 'unknown-player')
      const players = s.players.filter((p) => p.id !== msg.id)
      // Hôte parti : le plus ancien joueur restant devient hôte ('' si plus personne).
      const hostId = msg.id === s.hostId ? (players[0]?.id ?? '') : s.hostId
      // En attente, un départ annule les « prêt » (la composition a changé).
      const next = s.phase === 'waiting' ? players.map((p) => ({ ...p, ready: false })) : players
      return { ...s, players: next, hostId }
    }
    case 'ready': {
      if (!s.players.some((p) => p.id === msg.id)) return fail(s, 'unknown-player')
      return { ...s, players: s.players.map((p) => (p.id === msg.id ? { ...p, ready: msg.ready } : p)) }
    }
    case 'settings': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      // Réglages modifiés : chacun doit reconfirmer.
      return { ...s, settings: { ...s.settings, ...cleanRulesPatch(msg.settings) }, players: s.players.map((p) => ({ ...p, ready: false })) }
    }
    case 'region': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      if (s.required.length > 0) return s // sauvegarde déjà lancée : sa région est figée
      if (msg.region !== 'kanto' && msg.region !== 'hoenn' && msg.region !== 'sinnoh') return s
      if (msg.region === (s.region ?? 'kanto')) return s
      return { ...s, region: msg.region, players: s.players.map((p) => ({ ...p, ready: false })) }
    }
    case 'capacity': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      return { ...s, capacity: Math.max(clampCapacity(msg.capacity), s.players.length) }
    }
    case 'kick': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      const t = s.players.find((p) => p.id === msg.target)
      if (!t) return fail(s, 'unknown-player')
      if (t.id === s.hostId) return fail(s, 'cannot-kick')
      return {
        ...s,
        players: s.players.filter((p) => p.id !== t.id).map((p) => ({ ...p, ready: false })),
        banned: [...s.banned, t.name],
        required: s.required.filter((r) => nameKey(r) !== nameKey(t.name))
      }
    }
    case 'team': {
      const t = s.players.find((p) => p.id === msg.target)
      if (!t) return fail(s, 'unknown-player')
      if (msg.id !== msg.target && msg.id !== s.hostId) return fail(s, 'not-host')
      const team = Math.max(0, Math.min(MAX_TEAMS, Math.floor(msg.team) || 0))
      if (team > 0 && s.players.filter((p) => p.team === team && p.id !== t.id).length >= TEAM_SIZE) return fail(s, 'team-full')
      return { ...s, players: s.players.map((p) => (p.id === t.id ? { ...p, team } : p)) }
    }
    case 'shuffle-teams': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      return { ...s, players: shuffleTeams(s.players, msg.seed) }
    }
    case 'launch': {
      if (msg.id !== s.hostId) return fail(s, 'not-host')
      const without = !!msg.force && s.required.length > 0 && missingPlayers(s).length > 0
      if (s.players.length < MIN_PLAYERS && !without) return fail(s, 'too-few')
      if (missingPlayers(s).length > 0 && !without) return fail(s, 'missing-players')
      if (!allReady(s)) return fail(s, 'not-ready')
      // Mode équipe : ceux qui n'ont pas choisi sont placés dans les équipes incomplètes.
      // Nouvelle partie : le Random est rogné aux générations que tous les joueurs possèdent.
      const r = s.settings.random
      const settings = r && s.required.length === 0 && !msg.keepRandom ? { ...s.settings, random: clampRandom(r, lobbyGenCap(s.players)) } : s.settings
      return { ...s, settings, phase: 'started', players: s.settings.teams ? fillTeams(s.players) : s.players }
    }
  }
}

// Place les joueurs sans équipe dans les équipes qui ont encore de la place (la plus petite d'abord).
export function fillTeams(players: LobbyPlayer[]): LobbyPlayer[] {
  const count = (list: LobbyPlayer[], t: number): number => list.filter((p) => p.team === t).length
  let out = players.map((p) => ({ ...p }))
  for (const p of out) {
    if (p.team > 0) continue
    let best = 0
    for (let t = 1; t <= MAX_TEAMS; t++) if (count(out, t) < TEAM_SIZE && (best === 0 || count(out, t) < count(out, best))) best = t
    p.team = best // 0 si tout est plein (impossible à 8 joueurs max)

  }
  return out
}

// Équipes au hasard (tirage reproductible avec la graine) : 2 par équipe.
export function shuffleTeams(players: LobbyPlayer[], seed: number): LobbyPlayer[] {
  let x = seed >>> 0 || 1
  const rnd = (): number => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296)
  const order = players.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const teams = Math.min(MAX_TEAMS, Math.max(1, Math.ceil(players.length / TEAM_SIZE)))
  const out = players.map((p) => ({ ...p }))
  order.forEach((idx, k) => (out[idx].team = (k % teams) + 1))
  return out
}

// Équipe de chaque joueur (identifiant réseau en minuscules -> numéro), pour la partie.
export function teamMap(s: Pick<LobbyState, 'players'>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of s.players) if (p.team > 0) out[nameKey(p.id)] = p.team
  return out
}
