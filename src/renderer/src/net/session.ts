import { useSyncExternalStore } from 'react'
import { isValidUsername, normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import { cleanIds } from '@shared/coop/gameIds'
import { SteadyTransport } from './steadyTransport'
import type { MateLink } from './mateLink'
import { FriendsService } from './friendsService'
import { PeerTransport } from './peerTransport'
import { TransportError, type Transport } from './transport'
import { tr } from '@shared/lang/tr'

export type NetStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'name-taken' | 'error' | 'invalid'

export interface NetSnapshot {
  status: NetStatus
  username: string
  mate: string // 2J scindé, « Ensemble » : joueur de l'autre moitié, joignable sans Internet ('' = aucun)
  invites: string[] // hôtes qui m'ont invité à leur salon
  inGame: Record<string, string> // hôte -> sauvegarde multi : invitation à une partie déjà en cours
  via: Record<string, string> // hôte -> ami qui m'a invité à sa place (n'importe quel joueur peut inviter)
  ids: Record<string, string[]> // hôte -> autres identifiants de la partie où il m'invite
  saves: Record<string, string> // hôte -> sauvegarde multi de son salon (pour proposer mes sauvegardes)
  arenaInvites: string[] // hôtes qui m'ont invité à leur Arène
  version: number // change à chaque mise à jour (pour React)
}

// Session réseau unique de l'application : survit au changement d'écran (lanceur, amis, salon).
let transport: Transport | null = null
let friends: FriendsService | null = null
let snap: NetSnapshot = { status: 'offline', username: '', mate: '', invites: [], inGame: {}, via: {}, ids: {}, saves: {}, arenaInvites: [], version: 0 }
const subs = new Set<() => void>()
let offInvite: (() => void) | null = null
let offStatus: (() => void) | null = null
let steady: SteadyTransport | null = null
let link: MateLink | null = null
let giveUp: ReturnType<typeof setTimeout> | null = null

function set(p: Partial<NetSnapshot>): void {
  snap = { ...snap, ...p, version: snap.version + 1 }
  subs.forEach((f) => f())
}

export function getSnapshot(): NetSnapshot {
  return snap
}
export function subscribe(cb: () => void): () => void {
  subs.add(cb)
  return () => subs.delete(cb)
}
// On peut jouer à plusieurs : en ligne, ou avec l'autre moitié de l'écran.
export const canPlay = (n: Pick<NetSnapshot, 'status' | 'mate'>): boolean => n.status === 'online' || n.mate !== ''
export const getMate = (): MateLink | null => link

// 2J scindé, « Ensemble » : le tuyau existe avant toute connexion, et reste quand Internet part.
export function setMate(l: MateLink | null): void {
  link = l
  if (!l) {
    steady?.setMate(null)
    if (snap.status !== 'online' && snap.status !== 'reconnecting') transport = null
    return set({ mate: '' })
  }
  if (steady?.name !== l.me) steady = new SteadyTransport(l.me)
  steady.setMate(l)
  transport = steady
  const closed = l.onChange
  l.onChange = (mate, before) => {
    set({ mate, username: l.me })
    closed?.(mate, before)
  }
  set({ mate: l.mate, username: l.me })
}

// Pendant une reconnexion, le transport reste utilisable (le jeu en cours garde son lien).
export function getTransport(): Transport | null {
  return canPlay(snap) || snap.status === 'reconnecting' ? transport : null
}
export function getFriends(): FriendsService | null {
  return snap.status === 'online' ? friends : null
}

// Se connecte (transport injectable pour les tests). Renvoie l'état final.
export async function connectNetwork(username: string, make?: () => Transport): Promise<NetStatus> {
  const name = normalizeUsername(username)
  if (!isValidUsername(name)) {
    set({ status: 'invalid', username: name })
    return 'invalid'
  }
  disconnectNetwork()
  set({ status: 'connecting', username: name })
  const prof = await window.api.getProfile()
  const t = make ? make() : new PeerTransport(prof.broker)
  try {
    await t.connect(name)
  } catch (e) {
    const code = e instanceof TransportError ? e.code : 'network'
    const status: NetStatus = code === 'id-taken' ? 'name-taken' : 'error'
    set({ status })
    return status
  }
  // même nom : on garde le même tuyau, la partie en cours reprend sur la nouvelle connexion
  if (steady?.name !== name) steady = new SteadyTransport(name)
  steady.attach(t)
  transport = steady
  offInvite = steady.onMessage((from, msg: NetMessage) => {
    if (msg.type === 'arena-invite') {
      if (from === snap.mate) return // l'autre moitié m'y emmène déjà (App, « follow »)
      if (!snap.arenaInvites.includes(from)) set({ arenaInvites: [...snap.arenaInvites, from] })
      return
    }
    if (msg.type !== 'lobby-invite') return
    // invité par un autre joueur que l'hôte : on rejoint l'hôte, on affiche qui a invité
    const named = normalizeUsername(String(msg.host ?? ''))
    const h = msg.host && isValidUsername(named) ? named : from
    if (h === normalizeUsername(name) || h === snap.mate) return // l'autre moitié : on est déjà ensemble
    const inGame = { ...snap.inGame }
    const via = { ...snap.via }
    const saves = { ...snap.saves }
    if (msg.groupId) inGame[h] = String(msg.groupId)
    else delete inGame[h]
    if (h !== from) via[h] = from
    else delete via[h]
    if (msg.save) saves[h] = String(msg.save)
    else delete saves[h]
    set({ invites: snap.invites.includes(h) ? snap.invites : [...snap.invites, h], inGame, via, saves, ids: { ...snap.ids, [h]: cleanIds(msg.ids) } })
  })
  friends = new FriendsService(steady, {
    me: name,
    load: () => window.api.getFriends(),
    save: (l) => window.api.setFriends(l),
    pollMs: 10000
  })
  await friends.start()
  offStatus = steady.onStatus((up) => onLinkChange(up))
  set({ status: 'online', ...unpackInvites() })
  return 'online'
}

// 2J scindé : la page se recharge en ouvrant l'écran partagé ; les invitations déjà reçues la suivent.
const PACK_KEY = 'twin-invites', PACK_MS = 120000
export function packInvites(): void {
  const { invites, inGame, via, ids, saves, arenaInvites } = snap
  if (invites.length + arenaInvites.length) localStorage.setItem(PACK_KEY, JSON.stringify({ at: Date.now(), kept: { invites, inGame, via, ids, saves, arenaInvites } }))
}
function unpackInvites(): Partial<NetSnapshot> {
  try {
    const p = JSON.parse(localStorage.getItem(PACK_KEY) ?? 'null') as { at: number; kept: Partial<NetSnapshot> } | null
    localStorage.removeItem(PACK_KEY)
    return p && Date.now() - p.at < PACK_MS ? p.kept : {}
  } catch {
    return {} // pas de page (essais) ou note illisible
  }
}

// Internet coupé : on passe « hors ligne (reconnexion) » tout de suite, amis compris.
// Revenu : en ligne. Toujours coupé au bout d'une minute : on repart de zéro (autoConnect refait la connexion).
function onLinkChange(up: boolean): void {
  if (giveUp) clearTimeout(giveUp)
  giveUp = null
  if (up) {
    if (snap.status === 'reconnecting') {
      set({ status: 'online' })
      friends?.refresh()
    }
    return
  }
  if (snap.status !== 'online') return
  friends?.allOffline()
  set({ status: 'reconnecting' })
  const stop = (): void => {
    if (snap.status !== 'reconnecting') return
    if (transport?.linked?.()) giveUp = setTimeout(stop, 60000) // le lien direct tient : on ne coupe pas une partie en cours
    else disconnectNetwork()
  }
  giveUp = setTimeout(stop, 60000)
}

export function dismissArenaInvite(host: string): void {
  set({ arenaInvites: snap.arenaInvites.filter((h) => h !== host) })
}

// Invitation reçue par l'autre moitié de l'écran : ce qu'elle disait de la partie à rejoindre.
export function noteInvite(o: { host: string; groupId?: string; save?: string; ids?: string[] }): void {
  const inGame = { ...snap.inGame }
  const saves = { ...snap.saves }
  if (o.groupId) inGame[o.host] = o.groupId
  else delete inGame[o.host]
  if (o.save) saves[o.host] = o.save
  else delete saves[o.host]
  set({ inGame, saves, ids: { ...snap.ids, [o.host]: cleanIds(o.ids) } })
}

export function dismissInvite(host: string): void {
  const inGame = { ...snap.inGame }
  const via = { ...snap.via }
  const saves = { ...snap.saves }
  delete inGame[host]
  delete via[host]
  delete saves[host]
  set({ invites: snap.invites.filter((h) => h !== host), inGame, via, saves })
}

export function disconnectNetwork(): void {
  friends?.stop()
  offInvite?.()
  offStatus?.()
  offStatus = null
  if (giveUp) clearTimeout(giveUp)
  giveUp = null
  transport?.disconnect()
  friends = null
  if (!link) transport = null
  offInvite = null
  set({ status: 'offline', invites: [], inGame: {}, via: {}, ids: {}, saves: {}, arenaInvites: [] })
}

export function useNet(): NetSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot)
}

export const STATUS_TEXT: Record<NetStatus, string> = {
  get offline() {
    return tr('Hors ligne', 'Offline')
  },
  get connecting() {
    return tr('Connexion…', 'Connecting…')
  },
  get online() {
    return tr('Connecté', 'Connected')
  },
  get reconnecting() {
    return tr('Connexion perdue : reconnexion…', 'Connection lost: reconnecting…')
  },
  get 'name-taken'() {
    return tr('Ton nom appartient à un autre joueur ou à ton autre PC : va dans Réglages > Réseau.', 'Your name belongs to another player or to your other PC: go to Settings > Network.')
  },
  get error() {
    return tr('Connexion impossible (Internet ou serveur).', 'Cannot connect (Internet or server).')
  },
  get invalid() {
    return tr('Nom invalide : 3 à 16 caractères (lettres, chiffres, _ ou -).', 'Invalid name: 3 to 16 characters (letters, digits, _ or -).')
  }
}
