// Partie coop EN COURS (après le salon) : qui joue, équipes, règles, pause, hôte. Machine à états pure (JSON).
// L'hôte l'applique et diffuse l'état ; chacun en garde une copie, ce qui permet de transférer l'hôte s'il part.
import { tr } from '../lang/tr'
import type { Region } from '../game'
import { trRecord } from '../trLazy'
import { MAX_PLAYERS, MAX_TEAMS, TEAM_SIZE, type LobbySettings, type LobbyState, type StartPosition } from './lobby'
import { TEAM_NAMES } from './teams'
import { normalizeUsername } from './netProtocol'
import { cleanVotePatch, tallyVote, type RulesVote } from './rulesVote'

export const PVP_JOIN_SHIELD_MS = 5 * 60 * 1000 // arrivé en cours de partie : 5 min sans PvP
export const HOST_GRACE_MS = 8000 // hôte injoignable aussi longtemps : on en désigne un autre

export interface RoomPlayer {
  name: string // nom d'utilisateur (minuscules) = identifiant réseau
  team: number // 0 = aucune
  late: boolean // arrivé après le lancement (bouclier PvP)
}

export interface GameRoomState {
  epoch: number // +1 à chaque changement d'hôte
  host: string
  groupId: string // sauvegarde multi
  region?: Region // région de la partie (absente = Kanto) : tous jouent la même
  players: RoomPlayer[] // ordre d'arrivée : le premier restant devient hôte
  members: string[] // tous ceux qui ont déjà joué cette sauvegarde (reviennent sans invitation)
  invited: string[] // invités pas encore membres
  banned: string[]
  capacity: number
  settings: LobbySettings
  start: StartPosition
  paused: string | null // pause : joueur attendu (reprise automatique à son retour)
  vote?: RulesVote | null // changement de règles proposé, en attente des voix (seul moyen de changer les règles)
  lastError: RoomError | null
}

export type RoomError = 'banned' | 'not-invited' | 'full' | 'not-host' | 'team-full' | 'unknown-player' | 'vote-running'

export type RoomMessage =
  | { type: 'join'; by: string }
  | { type: 'leave'; by: string; name: string }
  | { type: 'team'; by: string; name: string; team: number }
  | { type: 'invite'; by: string; name: string }
  | { type: 'pause'; by: string; waitFor: string }
  | { type: 'resume'; by: string }
  | { type: 'vote'; by: string; patch: unknown } // propose un changement de règles
  | { type: 'ballot'; by: string; yes: boolean } // vote pour / contre le changement proposé

const key = normalizeUsername
const uniq = (l: string[]): string[] => [...new Set(l.map(key).filter(Boolean))]
const has = (l: string[], n: string): boolean => l.includes(key(n))

// Partie lancée depuis le salon : tous présents dès le départ (pas de bouclier).
export function fromLobby(l: LobbyState, groupId = l.groupId): GameRoomState {
  const players = l.players.map((p) => ({ name: key(p.id), team: l.settings.teams ? p.team : 0, late: false }))
  return {
    epoch: 1,
    host: key(l.hostId),
    groupId,
    region: l.region ?? 'kanto',
    players,
    members: uniq([...l.required, ...players.map((p) => p.name)]),
    invited: [],
    banned: uniq(l.banned),
    capacity: Math.max(l.capacity, players.length),
    settings: l.settings,
    start: { ...l.start },
    paused: null,
    lastError: null
  }
}

// Partie solo qui devient coop : l'hôte seul, ses règles deviennent celles du groupe.
export function soloRoom(me: string, groupId: string, settings: LobbySettings, start: StartPosition, region: Region = 'kanto'): GameRoomState {
  const n = key(me)
  return { epoch: 1, host: n, groupId, region, players: [{ name: n, team: 0, late: false }], members: [n], invited: [], banned: [], capacity: MAX_PLAYERS, settings, start: { ...start }, paused: null, lastError: null }
}

const fail = (s: GameRoomState, e: RoomError): GameRoomState => ({ ...s, lastError: e })
const teamCount = (s: GameRoomState, t: number, except = ''): number => s.players.filter((p) => p.team === t && p.name !== except).length

export function reduceRoom(state: GameRoomState, msg: RoomMessage): GameRoomState {
  const s: GameRoomState = { ...state, lastError: null }
  const by = key(msg.by)
  const isHost = by === s.host
  switch (msg.type) {
    case 'join': {
      if (s.players.some((p) => p.name === by)) return s
      if (has(s.banned, by)) return fail(s, 'banned')
      if (!has(s.members, by) && !has(s.invited, by)) return fail(s, 'not-invited')
      if (s.players.length >= s.capacity) return fail(s, 'full')
      return {
        ...s,
        players: [...s.players, { name: by, team: 0, late: true }],
        members: uniq([...s.members, by]),
        invited: s.invited.filter((n) => n !== by),
        paused: s.paused === by ? null : s.paused // celui qu'on attendait est revenu
      }
    }
    case 'leave': {
      const name = key(msg.name)
      if (by !== name && !isHost) return fail(s, 'not-host')
      if (!s.players.some((p) => p.name === name)) return fail(s, 'unknown-player')
      const players = s.players.filter((p) => p.name !== name)
      const voted = s.vote ? tallyVote(s.settings, { ...s.vote, yes: s.vote.yes.filter((n) => n !== name), no: s.vote.no.filter((n) => n !== name) }, players.length) : null
      const after = voted ? { ...s, players, settings: voted.settings, vote: voted.vote } : { ...s, players }
      if (name !== s.host) return after
      return { ...after, host: players[0]?.name ?? '', epoch: s.epoch + 1 }
    }
    case 'team': {
      const name = key(msg.name)
      if (by !== name && !isHost) return fail(s, 'not-host')
      if (!s.players.some((p) => p.name === name)) return fail(s, 'unknown-player')
      const team = Math.max(0, Math.min(MAX_TEAMS, Math.floor(msg.team) || 0))
      if (team > 0 && teamCount(s, team, name) >= TEAM_SIZE) return fail(s, 'team-full')
      return { ...s, players: s.players.map((p) => (p.name === name ? { ...p, team } : p)) }
    }
    case 'invite': {
      if (!isHost && !s.players.some((p) => p.name === by)) return fail(s, 'not-host') // tout joueur présent peut inviter
      const name = key(msg.name)
      if (has(s.banned, name)) return fail(s, 'banned')
      return has(s.members, name) ? s : { ...s, invited: uniq([...s.invited, name]) }
    }
    case 'pause':
      if (!isHost) return fail(s, 'not-host')
      return { ...s, paused: key(msg.waitFor) }
    case 'resume':
      if (!isHost) return fail(s, 'not-host')
      return { ...s, paused: null }
    case 'vote': {
      if (!s.players.some((p) => p.name === by)) return fail(s, 'unknown-player')
      if (s.vote) return fail(s, 'vote-running')
      const patch = cleanVotePatch(msg.patch, s.settings)
      if (Object.keys(patch).length === 0) return s
      const r = tallyVote(s.settings, { by, patch, yes: [by], no: [] }, s.players.length)
      return { ...s, settings: r.settings, vote: r.vote }
    }
    case 'ballot': {
      if (!s.vote || !s.players.some((p) => p.name === by)) return s
      const yes = s.vote.yes.filter((n) => n !== by)
      const no = s.vote.no.filter((n) => n !== by)
      const r = tallyVote(s.settings, { ...s.vote, yes: msg.yes ? [...yes, by] : yes, no: msg.yes ? no : [...no, by] }, s.players.length)
      return { ...s, settings: r.settings, vote: r.vote }
    }
  }
}

// Deux hôtes après une coupure : on garde l'état au plus grand epoch, à égalité l'hôte au plus petit nom.
export function preferState(a: GameRoomState, b: GameRoomState): GameRoomState {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b
  return a.host <= b.host ? a : b
}

export interface TeamSlot {
  team: number
  name: string
  players: string[]
  free: number
}

// Équipes déjà formées (écran de choix du nouveau venu).
export function teamsView(s: GameRoomState): TeamSlot[] {
  const out: TeamSlot[] = []
  for (let t = 1; t <= MAX_TEAMS; t++) {
    const players = s.players.filter((p) => p.team === t).map((p) => p.name)
    out.push({ team: t, name: TEAM_NAMES[t], players, free: TEAM_SIZE - players.length })
  }
  return out
}

export const teamsOf = (s: GameRoomState): Record<string, number> =>
  Object.fromEntries(s.players.filter((p) => p.team > 0).map((p) => [p.name, p.team]))

// Le nouveau venu doit-il choisir une équipe avant d'entrer ?
export const needsTeam = (s: GameRoomState, me: string): boolean =>
  !!s.settings.teams && (s.players.find((p) => p.name === key(me))?.team ?? 0) === 0 && teamsView(s).some((t) => t.free > 0)

// Bouclier PvP d'un joueur arrivé en cours (seenAt = heure locale où on l'a vu arriver).
export const shielded = (seenAt: number | undefined, now: number): boolean => seenAt !== undefined && now - seenAt < PVP_JOIN_SHIELD_MS

// Lignes de chat qui décrivent le changement d'état (chez chaque joueur, sans réseau en plus).
export function roomNotices(prev: GameRoomState | null, next: GameRoomState, me: string): string[] {
  if (!prev) return []
  const m = key(me)
  const who = (n: string): string => (n === m ? tr('Tu', 'You') : n)
  const out: string[] = []
  const before = new Map(prev.players.map((p) => [p.name, p]))
  const after = new Map(next.players.map((p) => [p.name, p]))
  for (const [n] of after) if (!before.has(n)) out.push(n === m ? tr('Tu as rejoint la partie.', 'You joined the game.') : tr(`${n} a rejoint la partie.`, `${n} joined the game.`))
  for (const [n] of before) if (!after.has(n)) out.push(tr(`${n} a quitté la partie.`, `${n} left the game.`))
  for (const [n, p] of after) {
    const old = before.get(n)
    if (p.team > 0 && old && old.team !== p.team) out.push(tr(`${who(n)} ${n === m ? 'rejoins' : 'rejoint'} l’équipe ${TEAM_NAMES[p.team]}.`, `${who(n)} ${n === m ? 'join' : 'joined'} the ${TEAM_NAMES[p.team]} team.`))
  }
  if (next.host && next.host !== prev.host) out.push(next.host === m ? tr('Tu es le nouvel hôte.', 'You are the new host.') : tr(`${next.host} est le nouvel hôte.`, `${next.host} is the new host.`))
  if (next.paused && next.paused !== prev.paused) out.push(tr(`Partie en pause : en attente de ${next.paused}.`, `Game paused: waiting for ${next.paused}.`))
  if (!next.paused && prev.paused) out.push(tr('La partie reprend.', 'The game resumes.'))
  if (next.vote && !prev.vote) out.push(tr(`${next.vote.by} propose de changer les règles : vote dans Paramètres > Partie.`, `${next.vote.by} proposes a rules change: vote in Settings > Game.`))
  const changed = JSON.stringify(prev.settings) !== JSON.stringify(next.settings)
  if (changed) out.push(tr('Vote accepté : nouvelles règles appliquées.', 'Vote passed: new rules applied.'))
  else if (prev.vote && !next.vote) out.push(tr('Vote refusé : les règles ne changent pas.', 'Vote rejected: the rules stay the same.'))
  return out
}

// Joueurs arrivés en cours entre deux états (pour démarrer leur bouclier PvP).
export function newLatePlayers(prev: GameRoomState | null, next: GameRoomState): string[] {
  return next.players.filter((p) => p.late && !prev?.players.some((q) => q.name === p.name)).map((p) => p.name)
}

export const ROOM_ERROR_TEXT = trRecord(
  {
    banned: 'Tu as été exclu de cette sauvegarde.',
    'not-invited': 'Il faut une invitation de l’hôte pour rejoindre cette partie.',
    full: 'La partie est complète.',
    'not-host': 'Seul l’hôte peut faire ça.',
    'team-full': 'Cette équipe est complète.',
    'unknown-player': 'Joueur inconnu.',
    'vote-running': 'Un vote est déjà en cours.',
    'host-offline': 'L’hôte n’est plus en ligne.',
    timeout: 'L’hôte ne répond pas.',
    closed: 'La partie est terminée.'
  },
  {
    banned: 'You were kicked from this save.',
    'not-invited': 'You need an invitation from the host to join this game.',
    full: 'The game is full.',
    'not-host': 'Only the host can do that.',
    'team-full': 'This team is full.',
    'unknown-player': 'Unknown player.',
    'vote-running': 'A vote is already running.',
    'host-offline': 'The host is no longer online.',
    timeout: 'The host is not responding.',
    closed: 'The game has ended.'
  }
) as Record<RoomError | 'host-offline' | 'timeout' | 'closed', string>
