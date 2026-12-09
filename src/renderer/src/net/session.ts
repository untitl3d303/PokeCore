import { useSyncExternalStore } from 'react'
import { isValidUsername, normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import { FriendsService } from './friendsService'
import { PeerTransport } from './peerTransport'
import { TransportError, type Transport } from './transport'
import { tr } from '@shared/lang/tr'

export type NetStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'name-taken' | 'error' | 'invalid'

export interface NetSnapshot {
  status: NetStatus
  username: string
  invites: string[] // hôtes qui m'ont invité à leur salon
  inGame: Record<string, string> // hôte -> sauvegarde multi : invitation à une partie déjà en cours
  version: number // change à chaque mise à jour (pour React)
}

// Session réseau unique de l'application : survit au changement d'écran (lanceur, amis, salon).
let transport: Transport | null = null
let friends: FriendsService | null = null
let snap: NetSnapshot = { status: 'offline', username: '', invites: [], inGame: {}, version: 0 }
const subs = new Set<() => void>()
let offInvite: (() => void) | null = null
let offStatus: (() => void) | null = null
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
// Pendant une reconnexion, le transport reste utilisable (le jeu en cours garde son lien).
export function getTransport(): Transport | null {
  return snap.status === 'online' || snap.status === 'reconnecting' ? transport : null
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
  transport = t
  offInvite = t.onMessage((from, msg: NetMessage) => {
    if (msg.type !== 'lobby-invite') return
    const inGame = { ...snap.inGame }
    if (msg.groupId) inGame[from] = String(msg.groupId)
    else delete inGame[from]
    set({ invites: snap.invites.includes(from) ? snap.invites : [...snap.invites, from], inGame })
  })
  friends = new FriendsService(t, {
    me: name,
    load: () => window.api.getFriends(),
    save: (l) => window.api.setFriends(l),
    pollMs: 10000
  })
  await friends.start()
  offStatus = t.onStatus?.((up) => onLinkChange(up)) ?? null
  set({ status: 'online' })
  return 'online'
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
  giveUp = setTimeout(() => {
    if (snap.status === 'reconnecting') disconnectNetwork()
  }, 60000)
}

export function dismissInvite(host: string): void {
  const inGame = { ...snap.inGame }
  delete inGame[host]
  set({ invites: snap.invites.filter((h) => h !== host), inGame })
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
  transport = null
  offInvite = null
  set({ status: 'offline', invites: [], inGame: {} })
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
    return tr('Ce nom d’utilisateur est déjà pris : choisis-en un autre.', 'This username is already taken: pick another one.')
  },
  get error() {
    return tr('Connexion impossible (Internet ou serveur).', 'Cannot connect (Internet or server).')
  },
  get invalid() {
    return tr('Nom invalide : 3 à 16 caractères (lettres, chiffres, _ ou -).', 'Invalid name: 3 to 16 characters (letters, digits, _ or -).')
  }
}
