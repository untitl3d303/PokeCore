// Protocole réseau coop : noms d'utilisateur, identifiants PeerJS, messages sérialisables (JSON).
// Seul le nom d'utilisateur sort de l'ordinateur : jamais de ROM, de cache, de sauvegarde ni de chemin.
import type { LobbyError, LobbyMessage, LobbyState } from './lobby'
import type { PlayerState } from './presence'
import type { DuelMsg } from './duelProtocol'
import type { ChatMsg } from './chat'
import type { GameRoomState, RoomMessage, RulesNote } from './gameRoom'
import { TRADE_TYPES, type TradeMessage } from './tradeProtocol'
import type { ShinyNetMsg } from '../shinyHunt'
import type { HofNetMsg } from './hallOfFame'
import type { SbNetMsg } from './secretBases'
import type { BlendMsg } from './blendNet'
import type { CrushMsg } from './berryCrushNet'
import type { SoulLinkMsg } from '../soulLink'
import type { ArenaMsg, ArenaState } from '../arena/room'

export const PEER_PREFIX = 'pokecoop-v1-'
export const USERNAME_MIN = 3
export const USERNAME_MAX = 16

// Nom normalisé : minuscules, sans espaces autour. Valide = 3 à 16 caractères parmi a-z 0-9 _ -.
export function normalizeUsername(raw: string): string {
  return String(raw ?? '').trim().toLowerCase()
}

export function isValidUsername(raw: string): boolean {
  const n = normalizeUsername(raw)
  return n.length >= USERNAME_MIN && n.length <= USERNAME_MAX && /^[a-z0-9_-]+$/.test(n)
}

export function peerIdFor(username: string): string {
  return PEER_PREFIX + normalizeUsername(username)
}

// Nom d'utilisateur d'un identifiant PeerJS ('' si l'identifiant n'est pas de chez nous).
export function usernameOf(peerId: string): string {
  return peerId.startsWith(PEER_PREFIX) && isValidUsername(peerId.slice(PEER_PREFIX.length)) ? peerId.slice(PEER_PREFIX.length) : ''
}

export interface BrokerConfig {
  host: string // '' = serveur public PeerJS par défaut
  port: number
  path: string
  // Relais TURN optionnel (Metered, Cloudflare…) : utile quand 2 box refusent la connexion directe. '' = aucun.
  turnUrl: string
  turnUser: string
  turnPass: string
}
export const DEFAULT_BROKER: BrokerConfig = { host: '', port: 443, path: '/', turnUrl: '', turnUser: '', turnPass: '' }

// Adresses de relais acceptées (une ou plusieurs, séparées par espace ou virgule) :
// turn:hôte[:port][?transport=tcp] ou turns:… ; les autres sont ignorées.
export function turnUrls(raw: unknown): string[] {
  return String(raw ?? '')
    .split(/[\s,]+/)
    .filter((u) => /^turns?:\S+$/.test(u))
    .slice(0, 6)
}
export function cleanTurnUrl(raw: unknown): string {
  return turnUrls(String(raw ?? '').slice(0, 600)).join(' ')
}

export type FriendStatus = 'friend' | 'pending-out' | 'pending-in'
export interface FriendEntry {
  name: string // nom d'utilisateur normalisé
  status: FriendStatus
}

export type NetMessage =
  | { type: 'friend-request' }
  | { type: 'friend-accept' }
  | { type: 'friend-decline' }
  | { type: 'friend-remove' }
  | { type: 'presence'; reply: boolean } // « je suis en ligne » ; reply = réponds-moi
  // groupId = partie déjà en cours (rejoindre en jeu) ; host = hôte à rejoindre quand l'expéditeur n'est pas l'hôte ; save = sauvegarde multi du salon
  // ids = autres identifiants de la même partie (gameIds.ts)
  | { type: 'lobby-invite'; groupId?: string; host?: string; save?: string; ids?: string[] }
  | { type: 'lobby-vouch'; name: string } // un joueur du salon demande à l'hôte d'accepter un ami qu'il invite
  | { type: 'lobby-join'; gens?: number[]; duo?: string } // gens = générations de mes ROM (validé par reduce) ; duo = joueur du même PC, qui entre avec moi
  | { type: 'lobby-msg'; msg: LobbyMessage }
  | { type: 'lobby-state'; state: LobbyState }
  | { type: 'lobby-refused'; error: LobbyError | 'not-invited' | 'closed' }
  | { type: 'lobby-closed' }
  | { type: 'lobby-kicked' } // l'hôte t'exclut de la sauvegarde
  | { type: 'pos'; state: PlayerState } // position en jeu (envoyée à chaque pas et en battement de coeur)
  | { type: 'duel'; m: DuelMsg } // combat entre joueurs (duelProtocol.ts)
  | { type: 'chat'; m: ChatMsg } // chat de salon / d'équipe (chat.ts)
  | ShinyNetMsg // mode Shiny Hunt : mon dex Shiny (shinyHunt.ts)
  | SbNetMsg // coop Émeraude : ma base secrète (secretBases.ts)
  | BlendMsg // coop Émeraude : mixeur à baies entre amis (blendNet.ts)
  | CrushMsg // Croque-Baies entre amis (berryCrushNet.ts)
  | HofNetMsg // Panthéon coop : 1re victoire sur la Ligue (hallOfFame.ts)
  | SoulLinkMsg // Soul Link : ma table de captures liées (soulLink.ts)
  | TradeMessage // échange de monstre entre joueurs (tradeProtocol.ts)
  // Partie en cours (gameRoom.ts) : rejoindre, revenir, quitter, hôte transféré.
  | { type: 'room-probe'; groupId: string } // « cette sauvegarde est-elle en cours chez toi ? »
  | { type: 'room-here'; groupId: string; host: string } // oui, chez cet hôte
  | { type: 'room-join'; groupId: string; duo?: string; back?: boolean; ids?: string[]; rules?: RulesNote } // voir RoomMessage 'join'
  | { type: 'room-state'; state: GameRoomState }
  | { type: 'room-refused'; groupId: string; error: string }
  | { type: 'room-msg'; msg: RoomMessage } // demande d'un joueur à l'hôte (team…)
  | { type: 'room-bye' } // je quitte la partie
  // Arène (onglet du lanceur, shared/arena/room.ts) : l'hôte de l'arène est l'autorité.
  | { type: 'arena-invite' }
  | { type: 'arena-join'; look?: number[]; duo?: string } // look = apparence de mon personnage ; duo = joueur du même PC, qui vient aussi
  | { type: 'arena-msg'; msg: ArenaMsg }
  | { type: 'arena-state'; state: ArenaState }
  | { type: 'arena-refused'; error: 'not-invited' | 'full' }
  | { type: 'arena-closed' }
  | { type: 'arena-kicked' }
  | { type: 'mech'; m?: unknown } // portes et barrières de Kanto et Hoenn partagées (shared/coop/mechSync.ts)
  | { type: 'gym'; m?: unknown } // arène de Sinnoh partagée (shared/coop/gymSync.ts : parseGymMsg)
  | { type: 'arena-b'; m?: unknown } // combat de l'Arène (shared/arena/battle.ts : parseArenaBattle)
  | { type: 'tower' } // Tour de Combat à deux (shared/coop/towerLinkNet.ts : parseLinkMsg)

const TYPES = new Set([
  'friend-request', 'friend-accept', 'friend-decline', 'friend-remove', 'presence',
  'lobby-invite', 'lobby-vouch', 'lobby-join', 'lobby-msg', 'lobby-state', 'lobby-refused', 'lobby-closed', 'lobby-kicked', 'pos', 'duel', 'chat', 'shiny', 'hof', 'sbase', 'blend', 'tower', ...TRADE_TYPES,
  'room-probe', 'room-here', 'room-join', 'room-state', 'room-refused', 'room-msg', 'room-bye', 'gym', 'mech',
  'arena-invite', 'arena-join', 'arena-msg', 'arena-state', 'arena-refused', 'arena-closed', 'arena-kicked', 'arena-b'
])

// Vérifie grossièrement qu'un objet reçu du réseau est un message connu (le réseau n'est pas fiable).
export function parseNetMessage(raw: unknown): NetMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const t = (raw as { type?: unknown }).type
  if (typeof t !== 'string' || !TYPES.has(t)) return null
  return raw as NetMessage
}
