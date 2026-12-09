import { applyState, cleanState, prune, removePlayer, type PlayerState, type PresenceTable } from '@shared/coop/presence'
import type { NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export const HEARTBEAT_MS = 2000

// Synchronisation en jeu : envoie ma position à chaque autre joueur du salon, reçoit les leurs.
// Tout-à-tous (pas de passage par l'hôte) : une position est petite et perdue vite.
export class CoopSync {
  table: PresenceTable = {}
  local: PlayerState | null = null
  private subs = new Set<() => void>()
  private offs: (() => void)[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private others: string[]

  constructor(private t: Transport, public me: string, players: string[], private now: () => number = Date.now) {
    this.others = players.filter((p) => p !== me)
    this.offs.push(t.onMessage((from, msg) => this.handle(from, msg)))
    this.offs.push(t.onPeerClose((p) => this.drop(p)))
    this.timer = setInterval(() => this.tick(), HEARTBEAT_MS)
  }

  subscribe(cb: () => void): () => void {
    this.subs.add(cb)
    return () => this.subs.delete(cb)
  }
  private emit(): void {
    this.subs.forEach((f) => f())
  }

  get friends(): string[] {
    return this.others
  }

  // Quelqu'un rejoint ou quitte la partie en cours : la liste suit, les partis disparaissent.
  setPlayers(players: string[]): void {
    this.others = players.filter((p) => p !== this.me)
    let next = this.table
    for (const p of Object.keys(this.table)) if (!this.others.includes(p)) next = removePlayer(next, p)
    if (next !== this.table) {
      this.table = next
      this.emit()
    }
    this.broadcast() // les nouveaux me voient tout de suite
  }

  // Ma position a changé (pas, changement de carte) : on la diffuse tout de suite.
  setLocal(s: PlayerState): void {
    this.local = s
    this.broadcast()
    this.emit()
  }

  private broadcast(): void {
    if (!this.local) return
    for (const p of this.others) void this.t.send(p, { type: 'pos', state: this.local })
  }

  // Battement de coeur : renvoie ma position (un nouvel arrivant me voit) et retire les absents.
  tick(): void {
    this.broadcast()
    const next = prune(this.table, this.now())
    if (Object.keys(next).length !== Object.keys(this.table).length) {
      this.table = next
      this.emit()
    }
  }

  private handle(from: string, msg: NetMessage): void {
    if (msg.type !== 'pos' || !this.others.includes(from)) return
    const s = cleanState(msg.state)
    if (!s) return
    const fresh = !(from in this.table)
    this.table = applyState(this.table, from, s, this.now())
    this.emit()
    if (fresh && this.local) void this.t.send(from, { type: 'pos', state: this.local }) // il vient d'arriver : il me voit tout de suite
  }

  private drop(p: string): void {
    const next = removePlayer(this.table, p)
    if (next !== this.table) {
      this.table = next
      this.emit()
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.offs.forEach((f) => f())
    this.offs = []
    this.table = {}
    this.emit()
  }
}

// Session de jeu coop en cours (null en solo).
let current: CoopSync | null = null
export function startCoop(t: Transport, me: string, players: string[]): CoopSync {
  current?.stop()
  current = new CoopSync(t, me, players)
  return current
}
export function getCoop(): CoopSync | null {
  return current
}
export function stopCoop(): void {
  current?.stop()
  current = null
}
