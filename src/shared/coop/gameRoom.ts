// Partie coop EN COURS (après le salon) : qui joue, équipes, règles, pause, hôte. Machine à états pure (JSON).
// L'hôte l'applique et diffuse l'état ; chacun en garde une copie, ce qui permet de transférer l'hôte s'il part.
import { tr } from '../lang/tr'
import type { Region } from '../game'
import { trRecord } from '../trLazy'
import { MAX_PLAYERS, MAX_TEAMS, TEAM_SIZE, type LobbySettings, type LobbyState, type StartPosition } from './lobby'
import { TEAM_NAMES } from './teams'
import { emptyTeam, moveTeam, partner, seats } from './duo'
import { normalizeUsername } from './netProtocol'
import { cleanVotePatch, tallyVote, type RulesVote } from './rulesVote'
import { knows, withIds } from './gameIds'
import type { MultiSave } from './multiSave'

export const PVP_JOIN_SHIELD_MS = 5 * 60 * 1000 // arrivé en cours de partie : 5 min sans PvP
const MAX_REV = 100000
export const HOST_GRACE_MS = 8000 // hôte injoignable aussi longtemps : on en désigne un autre

export interface RoomPlayer {
  name: string // nom d'utilisateur (minuscules) = identifiant réseau
  team: number // 0 = aucune
  late: boolean // arrivé après le lancement (bouclier PvP)
  duo?: string // 2J scindé : joueur du même PC
}

export interface RulesNote {
  rev: number
  settings: unknown
}

export interface GameRoomState {
  epoch: number // +1 à chaque changement d'hôte (0 = rouverte seul, personne n'est encore venu)
  host: string
  groupId: string // sauvegarde multi
  was?: string[] // autres identifiants de la même partie (gameIds.ts)
  region?: Region // région de la partie (absente = Kanto) : tous jouent la même
  players: RoomPlayer[] // ordre d'arrivée : le premier restant devient hôte
  members: string[] // tous ceux qui ont déjà joué cette sauvegarde (reviennent sans invitation)
  invited: string[] // invités pas encore membres
  banned: string[]
  held?: string[] // places gardées aux partenaires de duo qui arrivent
  capacity: number
  settings: LobbySettings
  start: StartPosition
  paused: string | null // pause : joueur attendu (reprise automatique à son retour)
  vote?: RulesVote | null // changement de règles proposé, en attente des voix (seul moyen de changer les règles)
  rulesRev?: number // votes acceptés depuis le début : les règles les plus récentes gagnent
  lastTeams?: Record<string, number> // dernière équipe de chacun : rendue à son retour
  lastError: RoomError | null
}

export type RoomError = 'banned' | 'not-invited' | 'full' | 'duo-full' | 'not-host' | 'team-full' | 'unknown-player' | 'vote-running'

export type RoomMessage =
  // asked = identifiant sous lequel il connaît la partie ; back = il l'a déjà jouée ; ids, rules = ce qu'il en sait
  | { type: 'join'; by: string; duo?: string; asked?: string; back?: boolean; ids?: unknown; rules?: RulesNote }
  | { type: 'release'; by: string; name: string } // hôte : le partenaire attendu n'est pas venu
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
const count = (l: Record<string, number>, team: number): number => Object.values(l).filter((t) => t === team).length

// Retient les équipes en cours.
const teamed = (s: GameRoomState): GameRoomState => (s.settings.teams ? { ...s, lastTeams: { ...s.lastTeams, ...teamsOf(s) } } : s)
// Résultat d'un vote ; accepté, les règles changent de numéro.
const voted = (s: GameRoomState, r: { settings: LobbySettings; vote: RulesVote | null }): GameRoomState => ({ ...s, settings: r.settings, vote: r.vote, ...(r.settings !== s.settings ? { rulesRev: (s.rulesRev ?? 0) + 1 } : {}) })
// Celui qui arrive apporte ce qu'il sait : autres identifiants de la partie, règles votées en l'absence de l'hôte.
function learn(s: GameRoomState, ids: unknown, rules: RulesNote | undefined): GameRoomState {
  const known = withIds(s, ids)
  const rev = Number(rules?.rev)
  if (!rules || !Number.isInteger(rev) || rev <= (s.rulesRev ?? 0) || rev > MAX_REV) return known
  return { ...known, settings: { ...s.settings, ...cleanVotePatch(rules.settings, s.settings) }, rulesRev: rev }
}

// Partie lancée depuis le salon : tous présents dès le départ (pas de bouclier).
export function fromLobby(l: LobbyState, groupId = l.groupId): GameRoomState {
  const players = l.players.map((p) => ({ name: key(p.id), team: l.settings.teams ? p.team : 0, late: false, ...(p.duo ? { duo: key(p.duo) } : {}) }))
  return teamed({
    epoch: 1,
    host: key(l.hostId),
    groupId,
    region: l.region ?? 'kanto',
    players,
    members: uniq([...l.required, ...players.map((p) => p.name)]),
    invited: uniq(l.held ?? []), // lancé sans attendre la deuxième moitié d'un duo : elle peut entrer
    banned: uniq(l.banned),
    capacity: Math.max(l.capacity, players.length),
    settings: l.settings,
    start: { ...l.start },
    paused: null,
    lastError: null
  })
}

// Partie solo qui devient coop : l'hôte seul, ses règles deviennent celles du groupe.
export function soloRoom(me: string, groupId: string, settings: LobbySettings, start: StartPosition, region: Region = 'kanto'): GameRoomState {
  const n = key(me)
  return { epoch: 1, host: n, groupId, region, players: [{ name: n, team: 0, late: false }], members: [n], invited: [], banned: [], capacity: MAX_PLAYERS, settings, start: { ...start }, paused: null, lastError: null }
}

// Partie déjà commencée, rouverte alors que personne n'y joue : on entre seul, les autres arrivent quand ils veulent.
export function resumeRoom(me: string, m: Pick<MultiSave, 'id' | 'was' | 'players' | 'banned' | 'region' | 'rulesRev' | 'teams'>, settings: LobbySettings, start: StartPosition): GameRoomState {
  const n = key(me)
  const solo = soloRoom(n, m.id, settings, start, m.region)
  const teams = m.teams ?? {}
  // jamais d'équipe : la moins remplie
  const free = Array.from({ length: MAX_TEAMS }, (_, i) => i + 1).sort((a, b) => count(teams, a) - count(teams, b))[0]
  return teamed({
    ...solo,
    epoch: 0,
    players: solo.players.map((p) => ({ ...p, team: settings.teams ? (teams[n] ?? free) : 0 })),
    members: uniq([n, ...m.players]),
    banned: uniq(m.banned),
    ...(m.was?.length ? { was: m.was } : {}),
    ...(m.rulesRev ? { rulesRev: m.rulesRev } : {}),
    lastTeams: teams
  })
}

const fail = (s: GameRoomState, e: RoomError): GameRoomState => ({ ...s, lastError: e })
const nameOf = (p: RoomPlayer): string => p.name

export function reduceRoom(state: GameRoomState, msg: RoomMessage): GameRoomState {
  const s: GameRoomState = { ...state, lastError: null }
  const by = key(msg.by)
  const isHost = by === s.host
  switch (msg.type) {
    case 'join': {
      if (s.players.some((p) => p.name === by)) return learn(s, msg.ids, msg.rules)
      if (has(s.banned, by)) return fail(s, 'banned')
      // il a déjà joué cette partie (un autre l'y a fait entrer sans nous, ou il la connaît sous un autre identifiant)
      const back = msg.back === true || (!!msg.asked && msg.asked !== s.groupId && knows(s, msg.asked))
      if (!back && !has(s.members, by) && !has(s.invited, by)) return fail(s, 'not-invited')
      const ids = s.players.map(nameOf), other = key(msg.duo ?? ''), duo = other && other !== by ? other : undefined
      if (!seats(ids, s.held, s.capacity, by)) return fail(s, 'full')
      const held = seats(ids, s.held, s.capacity, by, duo)
      if (!held) return fail(s, 'duo-full')
      if (duo && has(s.banned, duo)) return fail(s, 'banned')
      const me: RoomPlayer = { name: by, team: 0, late: true, ...(duo ? { duo } : {}) }
      // déjà choisie par son partenaire : même équipe
      const team = s.players.find((p) => p.name === duo && p.duo === by)?.team ?? 0
      const wanted = team || (s.settings.teams ? (s.lastTeams?.[by] ?? 0) : 0)
      if (wanted > 0 && s.players.filter((p) => p.team === wanted).length < TEAM_SIZE) me.team = wanted
      return teamed({
        ...learn(s, msg.ids, msg.rules),
        epoch: Math.max(1, s.epoch),
        players: [...s.players, me],
        members: uniq([...s.members, by]),
        invited: uniq([...s.invited.filter((n) => n !== by), ...(duo && !has(s.members, duo) && !ids.includes(duo) ? [duo] : [])]), // invité avec lui
        ...(s.held || held.length ? { held } : {}),
        paused: s.paused === by ? null : s.paused // celui qu'on attendait est revenu
      })
    }
    case 'release':
      if (!isHost) return fail(s, 'not-host')
      return { ...s, held: s.held?.filter((n) => n !== key(msg.name)) }
    case 'leave': {
      const name = key(msg.name)
      if (by !== name && !isHost) return fail(s, 'not-host')
      if (!s.players.some((p) => p.name === name)) return fail(s, 'unknown-player')
      const players = s.players.filter((p) => p.name !== name)
      const poll = s.vote ? tallyVote(s.settings, { ...s.vote, yes: s.vote.yes.filter((n) => n !== name), no: s.vote.no.filter((n) => n !== name) }, players.length) : null
      const duo = s.players.find((p) => p.name === name)?.duo
      const held = s.held && duo ? { held: s.held.filter((n) => n !== duo) } : {}
      const after = { ...(poll ? voted(s, poll) : s), players, ...held }
      if (name !== s.host) return after
      return { ...after, host: players[0]?.name ?? '', epoch: s.epoch + 1 }
    }
    case 'team': {
      const name = key(msg.name)
      if (by !== name && !isHost) return fail(s, 'not-host')
      const target = s.players.find((p) => p.name === name)
      if (!target) return fail(s, 'unknown-player')
      const team = Math.max(0, Math.min(MAX_TEAMS, Math.floor(msg.team) || 0))
      // un duo change d'équipe à deux ; séparé seulement s'il ne reste aucune équipe vide
      const players = moveTeam(s.players, target, team, nameOf, emptyTeam(s.players.filter((p) => p !== target && p !== partner(s.players, target, nameOf))) === 0)
      return players ? teamed({ ...s, players }) : fail(s, 'team-full')
    }
    case 'invite': {
      if (!isHost && !s.players.some((p) => p.name === by)) return fail(s, 'not-host') // tout joueur présent peut inviter
      const name = key(msg.name)
      if (has(s.banned, name)) return fail(s, 'banned')
      return has(s.members, name) ? s : { ...s, invited: uniq([...s.invited, name]) }
    }
    // pause et reprise : tout joueur présent
    case 'pause':
      if (!s.players.some((p) => p.name === by)) return fail(s, 'not-host')
      return { ...s, paused: key(msg.waitFor) }
    case 'resume':
      if (!s.players.some((p) => p.name === by)) return fail(s, 'not-host')
      return { ...s, paused: null }
    case 'vote': {
      if (!s.players.some((p) => p.name === by)) return fail(s, 'unknown-player')
      if (s.vote) return fail(s, 'vote-running')
      const patch = cleanVotePatch(msg.patch, s.settings)
      if (Object.keys(patch).length === 0) return s
      return voted(s, tallyVote(s.settings, { by, patch, yes: [by], no: [] }, s.players.length))
    }
    case 'ballot': {
      if (!s.vote || !s.players.some((p) => p.name === by)) return s
      const yes = s.vote.yes.filter((n) => n !== by)
      const no = s.vote.no.filter((n) => n !== by)
      return voted(s, tallyVote(s.settings, { ...s.vote, yes: msg.yes ? [...yes, by] : yes, no: msg.yes ? no : [...no, by] }, s.players.length))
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
  if (next.paused && next.paused !== prev.paused) out.push(tr(`Partie en pause : en attente de ${next.paused}.`, `Game paused: waiting for ${next.paused}.`))
  if (!next.paused && prev.paused) out.push(tr('La partie reprend.', 'The game resumes.'))
  if (next.vote && !prev.vote) out.push(tr(`${next.vote.by} propose de changer les règles : vote dans Paramètres > Partie.`, `${next.vote.by} proposes a rules change: vote in Settings > Game.`))
  const changed = JSON.stringify(prev.settings) !== JSON.stringify(next.settings)
  // sans vote : règles reçues en retrouvant les autres, rien à annoncer
  if (changed && (prev.vote || (prev.host === next.host && next.rulesRev === (prev.rulesRev ?? 0) + 1))) out.push(tr('Vote accepté : nouvelles règles appliquées.', 'Vote passed: new rules applied.'))
  else if (!changed && prev.vote && !next.vote) out.push(tr('Vote refusé : les règles ne changent pas.', 'Vote rejected: the rules stay the same.'))
  return out
}

// Joueurs arrivés en cours entre deux états (pour démarrer leur bouclier PvP).
export function newLatePlayers(prev: GameRoomState | null, next: GameRoomState): string[] {
  return next.players.filter((p) => p.late && !prev?.players.some((q) => q.name === p.name)).map((p) => p.name)
}

export const ROOM_ERROR_TEXT = trRecord(
  {
    banned: 'Tu as été exclu de cette sauvegarde.',
    'not-invited': 'Il faut une invitation pour rejoindre cette partie.',
    full: 'La partie est complète.',
    'duo-full': 'Il ne reste qu’une place : il en faut deux pour un duo.',
    'not-host': 'Impossible pour l’instant.',
    'team-full': 'Cette équipe est complète.',
    'unknown-player': 'Joueur inconnu.',
    'vote-running': 'Un vote est déjà en cours.',
    'host-offline': 'Plus personne ne joue à cette partie pour l’instant.',
    timeout: 'Personne ne répond dans cette partie.',
    closed: 'La partie est terminée.'
  },
  {
    banned: 'You were kicked from this save.',
    'not-invited': 'You need an invitation to join this game.',
    full: 'The game is full.',
    'duo-full': 'Only one slot left: a duo needs two.',
    'not-host': 'Not possible right now.',
    'team-full': 'This team is full.',
    'unknown-player': 'Unknown player.',
    'vote-running': 'A vote is already running.',
    'host-offline': 'Nobody is playing this game right now.',
    timeout: 'Nobody is responding in this game.',
    closed: 'The game has ended.'
  }
) as Record<RoomError | 'host-offline' | 'timeout' | 'closed', string>
