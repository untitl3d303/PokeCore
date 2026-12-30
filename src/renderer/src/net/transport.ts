import { normalizeUsername, type FriendEntry, type NetMessage } from '@shared/coop/netProtocol'
import { tr } from '@shared/lang/tr'

export type TransportErrorCode = 'id-taken' | 'network' | 'invalid'
export class TransportError extends Error {
  code: TransportErrorCode
  constructor(code: TransportErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

// Qui est là, d'après le serveur : all = liste entière, up / down = arrivés / partis.
export interface Presence {
  all?: string[]
  up?: string[]
  down?: string[]
}

// Transport = tuyau entre noms d'utilisateur. Les messages sont du JSON (NetMessage).
export interface Transport {
  // Se déclare au courtier sous ce nom. Rejette TransportError('id-taken') si le nom est déjà pris.
  connect(username: string): Promise<void>
  // true = remis ; false = destinataire absent (rien n'est mis en file : à l'appelant de renvoyer plus tard).
  send(to: string, msg: NetMessage): Promise<boolean>
  onMessage(cb: (from: string, msg: NetMessage) => void): () => void
  // Un correspondant avec qui on avait un lien s'est déconnecté.
  onPeerClose(cb: (peer: string) => void): () => void
  // Lien avec le serveur perdu (false) ou retrouvé (true) : Internet coupé, Wi-Fi qui saute.
  onStatus?(cb: (up: boolean) => void): () => void
  // Vrai : au moins un joueur est encore joignable en direct (même si le serveur ne répond plus).
  linked?(): boolean
  // Donne ma liste d'amis au serveur, qui prévient quand l'un d'eux arrive ou part. false = ce serveur ne sait pas le faire.
  watch?(list: FriendEntry[]): boolean
  onPresence?(cb: (p: Presence) => void): () => void
  disconnect(): void
}

// Transport en mémoire pour les tests : un « courtier » local, pas de réseau.
export class MemoryNetwork {
  private nodes = new Map<string, MemoryTransport>()
  create(): MemoryTransport {
    return new MemoryTransport(this)
  }
  register(name: string, t: MemoryTransport): void {
    if (this.nodes.has(name)) throw new TransportError('id-taken', tr('Ce nom d’utilisateur est déjà pris.', 'This username is already taken.'))
    this.nodes.set(name, t)
  }
  unregister(name: string): void {
    this.nodes.delete(name)
  }
  get(name: string): MemoryTransport | undefined {
    return this.nodes.get(name)
  }
}

export class MemoryTransport implements Transport {
  name = ''
  links = new Set<string>()
  msgCbs = new Set<(from: string, msg: NetMessage) => void>()
  closeCbs = new Set<(peer: string) => void>()
  constructor(private net: MemoryNetwork) {}

  async connect(username: string): Promise<void> {
    const n = normalizeUsername(username)
    if (!n) throw new TransportError('invalid', tr('Nom invalide.', 'Invalid name.'))
    this.net.register(n, this)
    this.name = n
  }

  async send(to: string, msg: NetMessage): Promise<boolean> {
    const target = this.net.get(normalizeUsername(to))
    if (!this.name || !target) return false
    this.links.add(target.name)
    target.links.add(this.name)
    const copy = JSON.parse(JSON.stringify(msg)) as NetMessage // comme sur un vrai réseau : une copie
    for (const cb of [...target.msgCbs]) cb(this.name, copy)
    return true
  }

  onMessage(cb: (from: string, msg: NetMessage) => void): () => void {
    this.msgCbs.add(cb)
    return () => this.msgCbs.delete(cb)
  }
  onPeerClose(cb: (peer: string) => void): () => void {
    this.closeCbs.add(cb)
    return () => this.closeCbs.delete(cb)
  }

  disconnect(): void {
    if (!this.name) return
    const me = this.name
    this.net.unregister(me)
    this.name = ''
    for (const p of this.links) {
      const other = this.net.get(p)
      if (other) {
        other.links.delete(me)
        for (const cb of [...other.closeCbs]) cb(me)
      }
    }
    this.links.clear()
  }
}
