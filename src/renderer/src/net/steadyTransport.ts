import type { FriendEntry, NetMessage } from '@shared/coop/netProtocol'
import { normalizeUsername } from '@shared/coop/netProtocol'
import type { MateLink } from './mateLink'
import type { Presence, Transport } from './transport'

// Tuyau qui survit aux reconnexions : après une longue coupure, la connexion est refaite à neuf (nouveau
// PeerTransport), mais la partie, le chat et les positions restent abonnés ici et reprennent tout seuls.
// 2J scindé : le joueur du même PC est joint directement (mateLink), que l'on soit en ligne ou non.
export class SteadyTransport implements Transport {
  private inner: Transport | null = null
  private mate: MateLink | null = null
  private offs: ((() => void) | undefined)[] = []
  private msgCbs = new Set<(from: string, msg: NetMessage) => void>()
  private closeCbs = new Set<(peer: string) => void>()
  private statusCbs = new Set<(up: boolean) => void>()
  private presenceCbs = new Set<(p: Presence) => void>()

  constructor(public name: string) {}

  setMate(link: MateLink | null): void {
    this.mate = link
    if (!link) return
    link.onMessage = (from, msg) => [...this.msgCbs].forEach((f) => f(from, msg))
    link.onChange = (_mate, before) => {
      if (before) [...this.closeCbs].forEach((f) => f(before))
    }
  }

  attach(t: Transport): void {
    this.disconnect()
    this.inner = t
    this.offs = [
      // l'autre joueur du PC ne parle que par le lien direct
      t.onMessage((from, msg) => from !== this.mate?.mate && [...this.msgCbs].forEach((f) => f(from, msg))),
      t.onPeerClose((p) => p !== this.mate?.mate && [...this.closeCbs].forEach((f) => f(p))),
      t.onStatus?.((up) => [...this.statusCbs].forEach((f) => f(up))),
      t.onPresence?.((p) => [...this.presenceCbs].forEach((f) => f(p)))
    ]
  }

  connect(): Promise<void> {
    return Promise.resolve() // déjà connecté par la session
  }
  async send(to: string, msg: NetMessage): Promise<boolean> {
    if (this.mate?.mate && normalizeUsername(to) === this.mate.mate) {
      this.mate.send(msg)
      return true
    }
    return this.inner ? this.inner.send(to, msg) : false
  }
  onMessage(cb: (from: string, msg: NetMessage) => void): () => void {
    this.msgCbs.add(cb)
    return () => this.msgCbs.delete(cb)
  }
  onPeerClose(cb: (peer: string) => void): () => void {
    this.closeCbs.add(cb)
    return () => this.closeCbs.delete(cb)
  }
  onStatus(cb: (up: boolean) => void): () => void {
    this.statusCbs.add(cb)
    return () => this.statusCbs.delete(cb)
  }
  watch(list: FriendEntry[]): boolean {
    return this.inner?.watch?.(list) ?? false
  }
  onPresence(cb: (p: Presence) => void): () => void {
    this.presenceCbs.add(cb)
    return () => this.presenceCbs.delete(cb)
  }
  linked(): boolean {
    return this.inner?.linked?.() ?? false
  }

  // Connexion abandonnée : les abonnés restent (la prochaine les reprend), sans croire que tout le monde est parti.
  disconnect(): void {
    this.offs.forEach((f) => f?.())
    this.offs = []
    this.inner?.disconnect()
    this.inner = null
  }
}
