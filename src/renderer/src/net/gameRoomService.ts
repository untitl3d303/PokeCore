// Partie coop EN COURS côté réseau : l'hôte applique reduceRoom et diffuse l'état ; chacun garde une copie.
// Départ de l'hôte (au revoir ou coupure de plus de HOST_GRACE_MS) : le premier joueur restant prend la main.
import { useSyncExternalStore } from 'react'
import { HOST_GRACE_MS, newLatePlayers, preferState, reduceRoom, roomNotices, shielded, type GameRoomState, type RoomMessage } from '@shared/coop/gameRoom'
import { normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export type RoomRole = 'host' | 'client'
export interface RoomSnap {
  state: GameRoomState | null
  role: RoomRole | null
  left: string[] // hôte : joueurs partis à signaler (fenêtre Continuer / Pause / Quitter)
  version: number
}

export class GameRoom {
  state: GameRoomState | null = null
  role: RoomRole | null = null
  left: string[] = []
  private offs: (() => void)[] = []
  private grace: ReturnType<typeof setTimeout> | null = null
  private seen = new Map<string, number>() // arrivés en cours : heure locale d'arrivée (bouclier PvP)
  private listeners = new Set<(prev: GameRoomState | null, next: GameRoomState) => void>()
  private joinWait: ((err: string | null) => void) | null = null
  private byes = new Set<string>() // partis volontairement : pas de retour automatique sur une position en retard
  stopped = false

  constructor(private t: Transport, public me: string, private now: () => number = Date.now) {
    this.me = normalizeUsername(me)
    this.offs.push(t.onMessage((from, msg) => this.handle(from, msg)))
    this.offs.push(t.onPeerClose((p) => this.gone(p)))
  }

  onChange(f: (prev: GameRoomState | null, next: GameRoomState) => void): () => void {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }

  private set(next: GameRoomState): void {
    const prev = this.state
    this.state = next
    const late = prev ? newLatePlayers(prev, next) : next.players.some((p) => p.late && p.name === this.me) ? [this.me] : []
    for (const n of late) this.seen.set(n, this.now())
    this.listeners.forEach((f) => f(prev, next))
  }

  // Joueur protégé du PvP (arrivé en cours depuis moins de 5 min).
  shielded(name: string): boolean {
    return shielded(this.seen.get(normalizeUsername(name)), this.now())
  }

  host(state: GameRoomState): void {
    this.role = 'host'
    this.set(state)
    this.broadcast()
  }

  follow(state: GameRoomState): void {
    this.role = 'client'
    this.set(state)
  }

  // Rejoindre une partie en cours : renvoie null (dedans) ou une erreur.
  async join(host: string, groupId: string, retryMs = 2500, tries = 6): Promise<string | null> {
    this.role = 'client'
    const done = new Promise<string | null>((r) => (this.joinWait = r))
    for (let i = 0; i < tries && this.joinWait; i++) {
      const ok = await this.t.send(host, { type: 'room-join', groupId })
      if (!ok) this.resolveJoin('host-offline')
      else await Promise.race([done, new Promise((r) => setTimeout(r, retryMs))])
    }
    this.resolveJoin('timeout')
    return done
  }

  // Actions : l'hôte les applique, un invité les envoie à l'hôte.
  act(msg: RoomMessage): void {
    if (!this.state || this.stopped) return
    const m = { ...msg, by: this.me } as RoomMessage
    if (this.role === 'host') this.apply(m)
    else void this.t.send(this.state.host, { type: 'room-msg', msg: m })
  }

  private apply(msg: RoomMessage): void {
    if (!this.state) return
    const next = reduceRoom(this.state, msg)
    if (next.lastError) return
    this.set(next)
    this.broadcast()
  }

  private broadcast(): void {
    if (!this.state || this.role !== 'host') return
    for (const p of this.state.players) if (p.name !== this.me) void this.t.send(p.name, { type: 'room-state', state: this.state })
  }

  private handle(from: string, msg: NetMessage): void {
    if (this.stopped) return
    const s = this.state
    if (msg.type === 'room-probe') {
      if (s && s.groupId === msg.groupId && s.host) void this.t.send(from, { type: 'room-here', groupId: s.groupId, host: s.host })
    } else if (msg.type === 'pos') {
      // coupure courte : l'hôte l'avait retiré, il joue toujours -> il revient tout seul
      if (this.role === 'host' && s && !this.byes.has(from) && s.members.includes(from) && !s.players.some((p) => p.name === from)) this.handle(from, { type: 'room-join', groupId: s.groupId })
    } else if (msg.type === 'room-join') {
      if (this.role !== 'host' || !s) return
      this.byes.delete(from)
      if (msg.groupId !== s.groupId) return void this.t.send(from, { type: 'room-refused', groupId: msg.groupId, error: 'closed' })
      const next = reduceRoom(s, { type: 'join', by: from })
      if (next.lastError) return void this.t.send(from, { type: 'room-refused', groupId: s.groupId, error: next.lastError })
      if (next === s || next.players.length === s.players.length) return void this.t.send(from, { type: 'room-state', state: s })
      this.left = this.left.filter((n) => n !== from)
      this.set(next)
      this.broadcast()
    } else if (msg.type === 'room-msg') {
      if (this.role === 'host' && s?.players.some((p) => p.name === from)) this.apply({ ...msg.msg, by: from } as RoomMessage)
    } else if (msg.type === 'room-bye') {
      this.byes.add(from)
      this.playerLeft(from)
    } else if (msg.type === 'room-refused') {
      if (this.joinWait) this.resolveJoin(msg.error)
    } else if (msg.type === 'room-state') {
      this.received(from, msg.state)
    }
  }

  private received(from: string, st: GameRoomState): void {
    if (!st || st.host !== from) return
    if (this.role === 'host' && this.state) {
      // deux hôtes (coupure) : le moins prioritaire se range derrière l'autre
      if (preferState(this.state, st) === this.state) return void this.t.send(from, { type: 'room-state', state: this.state })
      this.role = 'client'
    }
    if (this.grace) clearTimeout(this.grace)
    this.grace = null
    this.role = 'client'
    this.set(st)
    if (st.players.some((p) => p.name === this.me)) this.resolveJoin(null)
  }

  private resolveJoin(err: string | null): void {
    const w = this.joinWait
    this.joinWait = null
    w?.(err)
  }

  private playerLeft(name: string): void {
    const s = this.state
    if (!s || !s.players.some((p) => p.name === name) || name === this.me) return
    if (this.role === 'host') {
      this.apply({ type: 'leave', by: this.me, name })
      if (!this.left.includes(name)) this.left = [...this.left, name]
      this.listeners.forEach((f) => f(this.state, this.state!)) // pour la fenêtre de l'hôte
    } else if (name === s.host) this.hostGone()
  }

  // Hôte parti : chacun calcule le même remplaçant ; si c'est moi, je deviens hôte.
  private hostGone(): void {
    const s = this.state
    if (!s || this.role !== 'client') return
    const next = reduceRoom(s, { type: 'leave', by: s.host, name: s.host })
    if (next.lastError) return
    if (next.host === this.me) {
      this.left = [...this.left.filter((n) => n !== s.host), s.host] // le nouvel hôte est prévenu comme pour un joueur
      this.host(next)
    } else this.set(next) // le nouvel hôte va diffuser
  }

  private gone(peer: string): void {
    const s = this.state
    if (!s || this.stopped) return
    if (this.role === 'host') return this.playerLeft(peer)
    if (peer !== s.host || this.grace) return
    // lien coupé : on laisse le temps de revenir, puis on vérifie qu'il est vraiment injoignable avant de le remplacer
    this.grace = setTimeout(() => {
      void (async () => {
        const back = this.state?.host === peer && (await this.t.send(peer, { type: 'room-join', groupId: s.groupId }))
        this.grace = null
        if (!back && this.state?.host === peer && !this.stopped) this.hostGone()
      })()
    }, HOST_GRACE_MS)
  }

  dismissLeft(name: string): void {
    this.left = this.left.filter((n) => n !== name)
    if (this.state) this.listeners.forEach((f) => f(this.state, this.state!))
  }

  // Je quitte : tout le monde est prévenu (l'hôte retire ma place, ou les autres désignent un nouvel hôte).
  leave(): void {
    const s = this.state
    if (s && !this.stopped) for (const p of s.players) if (p.name !== this.me) void this.t.send(p.name, { type: 'room-bye' })
    this.stop()
  }

  stop(): void {
    this.stopped = true
    if (this.grace) clearTimeout(this.grace)
    this.resolveJoin('closed')
    this.offs.forEach((f) => f())
    this.offs = []
    this.listeners.clear()
  }
}

// Une sauvegarde multi est-elle en cours chez un de ses membres ? Renvoie l'hôte ou null.
export function probeRoom(t: Transport, groupId: string, members: string[], me: string, waitMs = 1500): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false
    const finish = (h: string | null): void => {
      if (done) return
      done = true
      off()
      clearTimeout(timer)
      resolve(h)
    }
    const off = t.onMessage((_from, msg) => {
      if (msg.type === 'room-here' && msg.groupId === groupId && msg.host && msg.host !== normalizeUsername(me)) finish(msg.host)
    })
    const timer = setTimeout(() => finish(null), waitMs)
    const others = members.map(normalizeUsername).filter((m) => m !== normalizeUsername(me))
    if (others.length === 0) finish(null)
    for (const m of others) void t.send(m, { type: 'room-probe', groupId })
  })
}

// ---- Partie en cours de l'application (une seule) ----
let current: GameRoom | null = null
let snap: RoomSnap = { state: null, role: null, left: [], version: 0 }
const subs = new Set<() => void>()
const refresh = (): void => {
  snap = { state: current?.state ?? null, role: current?.role ?? null, left: current?.left ?? [], version: snap.version + 1 }
  subs.forEach((f) => f())
}

export function startRoom(t: Transport, me: string): GameRoom {
  current?.stop()
  current = new GameRoom(t, me)
  current.onChange(refresh)
  refresh()
  return current
}
export const getGameRoom = (): GameRoom | null => current
export function leaveRoom(): void {
  current?.leave()
  current = null
  refresh()
}
export const isShielded = (name: string): boolean => !!current?.shielded(name)
// Lignes de chat d'un changement d'état, vues par moi.
export const noticesFor = (prev: GameRoomState | null, next: GameRoomState): string[] => (current ? roomNotices(prev, next, current.me) : [])

export function useGameRoom(): RoomSnap {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => snap
  )
}
