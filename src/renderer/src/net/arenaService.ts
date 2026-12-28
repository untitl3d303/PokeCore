// Arène en réseau : l'hôte (créateur) applique reduce() de shared/arena/room et renvoie l'état à tous ;
// les autres envoient leurs actions à l'hôte. Une seule arène à la fois, gardée ici (survit au changement d'onglet).
import { useSyncExternalStore } from 'react'
import { isValidUsername, normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import { createArena, cupRunning, reduce, type ArenaMsg, type ArenaState } from '@shared/arena/room'
import type { Transport } from './transport'
import { attachArenaBattle, setArenaLost } from './arenaBattle'
import { ArenaLink } from './arenaLink'

export type ArenaEnd = 'host-offline' | 'not-invited' | 'full' | 'closed' | 'kicked' | 'timeout'

export interface ArenaSnap {
  state: ArenaState | null // null = pas d'arène (ou connexion en cours)
  role: 'host' | 'guest' | null
  host: string | null // arène rejointe (invité)
  ended: ArenaEnd | null // pourquoi l'arène s'est fermée pour moi
  version: number
}

type Emit = (p: Partial<ArenaSnap>) => void

export interface Room {
  send(msg: ArenaMsg): void
  invite(friend: string): Promise<boolean>
  kick(name: string): Promise<void>
  close(): void
}

let snap: ArenaSnap = { state: null, role: null, host: null, ended: null, version: 0 }
let room: Room | null = null
let detachBattle: (() => void) | null = null // combat de l'Arène (net/arenaBattle.ts)
let link: ArenaLink | null = null // lien renforcé pendant les combats
function unbindBattle(): void {
  detachBattle?.()
  detachBattle = null
}
function dropLink(): void {
  link?.disconnect()
  link = null
}
// Pendant un combat ou un tournoi : messages perdus renvoyés, petites coupures attendues.
function solid(t: Transport, me: string, host: string): ArenaLink {
  const busy = (): boolean => !!snap.state?.battle || (!!snap.state && cupRunning(snap.state))
  const needed = (): string[] => (me === host ? (snap.state?.players ?? []).map((p) => p.id).filter((p) => p !== me) : [host])
  return (link = new ArenaLink(t, busy, needed, setArenaLost))
}
const subs = new Set<() => void>()

function set(p: Partial<ArenaSnap>): void {
  snap = { ...snap, ...p, version: snap.version + 1 }
  subs.forEach((f) => f())
}
export function useArena(): ArenaSnap {
  return useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => snap)
}
export const getArena = (): ArenaSnap => snap

// Hôte : crée l'arène, accepte les invités, diffuse l'état.
export class ArenaHost implements Room {
  private invited = new Set<string>()
  private offs: (() => void)[]
  private state: ArenaState

  constructor(private t: Transport, private me: string, look: number[] | null, private emit: Emit = set) {
    this.state = createArena(me, look)
    this.offs = [t.onMessage((from, msg) => this.handle(from, msg)), t.onPeerClose((p) => {
      if (this.state.players.some((q) => q.id === p)) this.apply({ type: 'leave', id: p })
    })]
    emit({ state: this.state, role: 'host', host: me, ended: null })
  }

  async invite(friend: string): Promise<boolean> {
    this.invited.add(normalizeUsername(friend))
    return this.t.send(friend, { type: 'arena-invite' })
  }
  async kick(name: string): Promise<void> {
    if (name === this.me || !this.state.players.some((p) => p.id === name)) return
    await this.t.send(name, { type: 'arena-kicked' })
    this.invited.delete(name)
    this.apply({ type: 'kick', id: this.me, target: name })
  }
  send(msg: ArenaMsg): void {
    this.apply({ ...msg, id: this.me } as ArenaMsg)
  }

  private apply(msg: ArenaMsg): void {
    const next = reduce(this.state, msg)
    if (next.lastError) return
    this.state = next
    this.emit({ state: next })
    for (const p of next.players) if (p.id !== this.me) void this.t.send(p.id, { type: 'arena-state', state: next })
  }

  private handle(from: string, msg: NetMessage): void {
    if (msg.type === 'arena-join') {
      if (this.state.players.some((p) => p.id === from)) {
        void this.t.send(from, { type: 'arena-state', state: this.state })
        return
      }
      if (!this.invited.has(from)) {
        void this.t.send(from, { type: 'arena-refused', error: 'not-invited' })
        return
      }
      const mate = normalizeUsername(String(msg.duo ?? ''))
      if (isValidUsername(mate)) this.invited.add(mate) // l'invité vient avec le joueur de son PC
      const next = reduce(this.state, { type: 'join', id: from, look: msg.look })
      if (next.lastError) void this.t.send(from, { type: 'arena-refused', error: 'full' })
      else this.apply({ type: 'join', id: from, look: msg.look })
    } else if (msg.type === 'arena-msg' && msg.msg && typeof msg.msg === 'object') {
      if (!this.state.players.some((p) => p.id === from)) return
      if (msg.msg.type === 'kick' || msg.msg.type === 'join') return // jamais pour un invité
      this.apply({ ...msg.msg, id: from } as ArenaMsg) // un invité n'agit que pour lui-même
    }
  }

  close(): void {
    for (const p of this.state.players) if (p.id !== this.me) void this.t.send(p.id, { type: 'arena-closed' })
    this.offs.forEach((f) => f())
  }
}

// Invité : rejoint l'arène d'un hôte, lui envoie ses actions, affiche l'état reçu.
export class ArenaGuest implements Room {
  private offs: (() => void)[]
  private done = false
  state: ArenaState | null = null
  private early = 0 // refus reçus avant que mon partenaire, lui invité, m'ait présenté

  constructor(private t: Transport, private me: string, private hostName: string, private look: number[] | null, private emit: Emit = set, private duo = '') {
    this.offs = [
      t.onMessage((from, msg) => this.handle(from, msg)),
      t.onPeerClose((p) => {
        if (p === hostName) this.end('closed')
      })
    ]
    emit({ state: null, role: 'guest', host: hostName, ended: null })
  }

  // Renvoie la demande tant que l'hôte ne répond pas, puis abandonne.
  async join(retryMs = this.duo ? 800 : 3000, tries = this.duo ? 30 : 8): Promise<void> {
    for (let i = 0; i < tries && !this.done && !this.state; i++) {
      const ok = await this.t.send(this.hostName, { type: 'arena-join', ...(this.look ? { look: this.look } : {}), ...(this.duo ? { duo: this.duo } : {}) })
      if (!ok) return this.end('host-offline')
      if (this.state || this.done) return
      await new Promise((r) => setTimeout(r, retryMs))
    }
    if (!this.done && !this.state) this.end('timeout')
  }

  private handle(from: string, msg: NetMessage): void {
    if (from !== this.hostName || this.done) return
    if (msg.type === 'arena-state' && msg.state && typeof msg.state === 'object') {
      this.state = msg.state
      this.emit({ state: msg.state })
    }
    else if (msg.type === 'arena-refused' && msg.error === 'not-invited' && this.duo && this.early++ < 5) return // join() redemande
    else if (msg.type === 'arena-refused') this.end(msg.error === 'full' ? 'full' : 'not-invited')
    else if (msg.type === 'arena-closed') this.end('closed')
    else if (msg.type === 'arena-kicked') this.end('kicked')
  }

  send(msg: ArenaMsg): void {
    if (!this.done) void this.t.send(this.hostName, { type: 'arena-msg', msg: { ...msg, id: this.me } as ArenaMsg })
  }
  async invite(): Promise<boolean> {
    return false // seul l'hôte invite
  }
  async kick(): Promise<void> {}

  private end(why: ArenaEnd): void {
    if (this.done) return
    this.done = true
    this.offs.forEach((f) => f())
    if (room === this) {
      room = null
      unbindBattle()
      dropLink()
    }
    this.emit({ state: null, role: null, host: null, ended: why })
  }
  close(): void {
    if (!this.done) this.send({ type: 'leave', id: this.me })
    this.done = true
    this.offs.forEach((f) => f())
  }
}

export function createArenaRoom(t: Transport, me: string, look: number[] | null): void {
  leaveArena()
  const l = solid(t, me, me)
  room = new ArenaHost(l, me, look)
  detachBattle = attachArenaBattle(l, me, me)
}
export function joinArenaRoom(t: Transport, me: string, host: string, look: number[] | null, duo = ''): void {
  leaveArena()
  const l = solid(t, me, host)
  room = new ArenaGuest(l, me, host, look, set, duo)
  detachBattle = attachArenaBattle(l, me, host)
  void (room as ArenaGuest).join()
}
// Action sans id (Omit réparti sur chaque sorte de message).
export type ArenaAction = ArenaMsg extends infer M ? (M extends ArenaMsg ? Omit<M, 'id'> : never) : never
export function arenaSend(msg: ArenaAction): void {
  room?.send({ ...msg, id: '' } as ArenaMsg) // id remplacé par l'hôte / le service
}
export const arenaInvite = (friend: string): Promise<boolean> => room?.invite(friend) ?? Promise.resolve(false)
export const arenaKick = (name: string): Promise<void> => room?.kick(name) ?? Promise.resolve()
export function leaveArena(): void {
  unbindBattle()
  room?.close()
  room = null
  dropLink()
  set({ state: null, role: null, host: null, ended: null })
}
// Jeu fermé pendant une arène : on prévient les autres tout de suite, sans les faire attendre.
if (typeof window !== 'undefined') window.addEventListener?.('beforeunload', () => leaveArena())
export const dismissArenaEnd = (): void => set({ ended: null })
