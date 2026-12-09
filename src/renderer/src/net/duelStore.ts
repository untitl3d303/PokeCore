// État partagé du combat entre joueurs (renderer) : instantané affiché, dépendances, envoi réseau.
// Utilisé par duelService.ts (déroulé) et duelSync.ts (réconciliation après une coupure).
import { useSyncExternalStore } from 'react'
import type { BattleView } from '@shared/battle'
import type { NetMessage } from '@shared/coop/netProtocol'
import type { DuelAssets, DuelState, Side } from '@shared/coop/duel'
import type { DuelLocation, DuelMsg, DuelRequest, DuelUpdate } from '@shared/coop/duelProtocol'
import { getSnapshot as netSnapshot, getTransport, subscribe as netSubscribe } from './session'
import type { Transport } from './transport'

export interface DuelSnapshot {
  state: DuelState | null
  side: Side
  incoming: { id: string; from: string } | null // proposition reçue, en attente de ma réponse
  view: BattleView | null // mon écran de combat
  battle: boolean // écran de combat ouvert
  waiting: boolean // opération en cours (blocage de la mise, lancement)
  notice: string | null // message pour le joueur (refus, résultat, erreur)
  error: string | null // ma mise ou ma validation refusée
  assets: DuelAssets | null
  version: number
}

// Dépendances (remplaçables dans les tests : deux joueurs simulés sans Electron ni PeerJS).
export interface DuelDeps {
  call: (req: DuelRequest) => Promise<unknown> // main : sauvegarde et simulateur
  onUpdate: (cb: (u: DuelUpdate) => void) => () => void
  transport: () => Transport | null
  me: () => string
  online: () => boolean // ma connexion marche
  subscribeNet: (cb: () => void) => () => void
}
let deps: DuelDeps | null = null
export const D = (): DuelDeps =>
  (deps ??= {
    call: (r) => window.api.duelCall(r),
    onUpdate: (cb) => window.api.onDuelUpdate(cb),
    transport: getTransport,
    me: () => netSnapshot().username,
    online: () => netSnapshot().status === 'online',
    subscribeNet: netSubscribe
  })
export function setDuelDeps(d: DuelDeps): void {
  deps = d
}
export const call = <T>(req: DuelRequest): Promise<T> => D().call(req) as Promise<T>

let snap: DuelSnapshot = { state: null, side: 0, incoming: null, view: null, battle: false, waiting: false, notice: null, error: null, assets: null, version: 0 }
const subs = new Set<() => void>()

export function set(p: Partial<DuelSnapshot>): void {
  snap = { ...snap, ...p, version: snap.version + 1 }
  subs.forEach((f) => f())
}
export function getDuel(): DuelSnapshot {
  return snap
}
export function subscribeDuel(cb: () => void): () => void {
  subs.add(cb)
  return () => subs.delete(cb)
}
export function useDuel(): DuelSnapshot {
  return useSyncExternalStore(subscribeDuel, getDuel)
}

export const opponent = (): string => (snap.state ? snap.state.players[snap.side === 0 ? 1 : 0] : '')
export const active = (s: DuelState | null): boolean => !!s && s.phase !== 'done' && s.phase !== 'cancelled'

export function send(to: string, m: DuelMsg): void {
  const t = D().transport()
  if (t && to) void t.send(to, { type: 'duel', m } as NetMessage)
}

// Où est le joueur (la partie est sauvegardée à chaque étape du règlement).
let locate: () => DuelLocation | null = () => null
export const where = (): DuelLocation | null => locate()
export function setLocator(f: () => DuelLocation | null): void {
  locate = f
}

// Déroulé en cours (partagé entre duelService et duelFlow).
export const live = {
  pendingAnswer: null as string | null, // id auquel j'ai dit oui (l'état arrive du proposeur)
  lastSeen: 0 // dernier message de l'adversaire
}
