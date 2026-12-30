import { isValidUsername, normalizeUsername, type FriendEntry, type NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export type FriendError = 'invalid' | 'self' | 'already-friends' | 'already-sent'

export interface FriendsOptions {
  me: string // mon nom d'utilisateur (normalisé)
  load: () => Promise<FriendEntry[]>
  save: (list: FriendEntry[]) => Promise<unknown>
  pollMs?: number // 0 = pas de nouvel essai périodique (tests)
}

// Amis : demandes par nom d'utilisateur, présence, renvoi des demandes aux absents.
// PeerJS ne livre pas aux absents : une demande reste « pending-out » et est renvoyée dès que l'ami apparaît.
export class FriendsService {
  private list: FriendEntry[] = []
  private online = new Set<string>()
  private seen = new Map<string, number>() // dernier message reçu de chaque contact (ms)
  private subs = new Set<() => void>()
  private offs: (() => void)[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private served = false // notre serveur annonce qui est là et garde les demandes pour les absents : rien à demander aux amis

  constructor(private t: Transport, private o: FriendsOptions) {}

  async start(): Promise<void> {
    this.list = await this.o.load()
    this.offs.push(this.t.onMessage((from, msg) => void this.handle(from, msg)))
    this.offs.push(this.t.onPeerClose((p) => {
      if (!this.served && this.online.delete(p)) this.emit()
    }))
    const off = this.t.onPresence?.((p) => {
      if (p.all) this.online = new Set(p.all)
      p.up?.forEach((n) => this.online.add(n))
      p.down?.forEach((n) => this.online.delete(n))
      this.emit()
    })
    if (off) this.offs.push(off)
    this.served = this.t.watch?.(this.list) ?? false
    if (this.served) {
      for (const e of this.list) if (e.status === 'pending-out') void this.tell(e.name, { type: 'friend-request' })
      this.emit()
      return
    }
    this.refresh() // sans attendre : un ami absent met plusieurs secondes à être déclaré absent, et on est déjà en ligne
    if (this.o.pollMs) this.timer = setInterval(() => void this.heartbeat(), this.o.pollMs)
    this.emit()
  }

  // Battement de cœur : on redemande « tu es là ? » à tout le monde. Un ami en ligne qui n'a rien
  // répondu depuis 2,5 tours passe hors ligne (Internet coupé chez lui : le lien ne se ferme pas tout seul).
  private async heartbeat(): Promise<void> {
    const limit = (this.o.pollMs ?? 0) * 2.5
    const now = Date.now()
    for (const n of [...this.online]) if (now - (this.seen.get(n) ?? 0) > limit) this.online.delete(n)
    await Promise.all(this.list.map((e) => this.probe(e.name)))
    this.emit()
  }

  // Moi hors ligne : plus personne n'est joignable.
  allOffline(): void {
    if (this.online.size === 0) return
    this.online.clear()
    this.emit()
  }
  // Moi de retour : on reteste tout le monde.
  refresh(): void {
    if (this.served) return // le serveur renvoie la liste à chaque reconnexion
    void this.probeAll().then(() => this.emit())
  }

  stop(): void {
    this.offs.forEach((f) => f())
    this.offs = []
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  subscribe(cb: () => void): () => void {
    this.subs.add(cb)
    return () => this.subs.delete(cb)
  }

  entries(): FriendEntry[] {
    return this.list.map((e) => ({ ...e }))
  }
  isOnline(name: string): boolean {
    return this.online.has(name)
  }
  friends(): string[] {
    return this.list.filter((e) => e.status === 'friend').map((e) => e.name)
  }

  private emit(): void {
    this.subs.forEach((f) => f())
  }
  private persist(): void {
    void this.o.save(this.list)
    if (this.served) this.t.watch?.(this.list)
    this.emit()
  }
  private find(name: string): FriendEntry | undefined {
    return this.list.find((e) => e.name === name)
  }
  private setStatus(name: string, status: FriendEntry['status']): void {
    const e = this.find(name)
    if (e) e.status = status
    else this.list.push({ name, status })
  }
  private drop(name: string): void {
    this.list = this.list.filter((e) => e.name !== name)
  }

  // Envoie ; un échec = l'ami est hors ligne.
  private async tell(to: string, msg: NetMessage): Promise<boolean> {
    if (this.served) return msg.type !== 'presence' && this.t.send(to, msg)
    const ok = await this.t.send(to, msg)
    if (!ok && this.online.delete(to)) this.emit()
    return ok
  }

  private async probe(name: string): Promise<void> {
    const ok = await this.tell(name, { type: 'presence', reply: true })
    // Seule une réponse prouve la présence (le relais « envoie » même vers un absent).
    // La demande d'ami en attente part avec : l'autre la reçoit dès qu'il est là, puis nous répond.
    if (ok) await this.flush(name)
  }
  private async probeAll(): Promise<void> {
    await Promise.all(this.list.map((e) => this.probe(e.name)))
  }
  private async probeOffline(): Promise<void> {
    await Promise.all(this.list.filter((e) => !this.online.has(e.name)).map((e) => this.probe(e.name)))
    this.emit()
  }
  // Renvoie ce qui était en attente pour un ami qui vient d'apparaître.
  private async flush(name: string): Promise<void> {
    if (this.find(name)?.status === 'pending-out') await this.tell(name, { type: 'friend-request' })
  }

  // ---- Actions de l'utilisateur ----
  async sendRequest(raw: string): Promise<FriendError | null> {
    const name = normalizeUsername(raw)
    if (!isValidUsername(name)) return 'invalid'
    if (name === this.o.me) return 'self'
    const cur = this.find(name)
    if (cur?.status === 'friend') return 'already-friends'
    if (cur?.status === 'pending-out') return 'already-sent'
    if (cur?.status === 'pending-in') {
      await this.accept(name) // il m'a déjà demandé : on devient amis
      return null
    }
    this.setStatus(name, 'pending-out')
    this.persist()
    if (this.served) await this.tell(name, { type: 'friend-request' })
    else await this.probe(name)
    return null
  }

  async accept(name: string): Promise<void> {
    if (this.find(name)?.status !== 'pending-in') return
    this.setStatus(name, 'friend')
    this.persist()
    await this.tell(name, { type: 'friend-accept' })
  }

  async decline(name: string): Promise<void> {
    if (this.find(name)?.status !== 'pending-in') return
    this.drop(name)
    this.persist()
    await this.tell(name, { type: 'friend-decline' })
  }

  async remove(name: string): Promise<void> {
    if (!this.find(name)) return
    this.drop(name)
    this.persist()
    await this.tell(name, { type: 'friend-remove' })
    this.online.delete(name)
    this.emit()
  }

  // ---- Messages reçus ----
  private async handle(from: string, msg: NetMessage): Promise<void> {
    const cur = this.find(from)
    if (cur) this.seen.set(from, Date.now()) // tout message prouve qu'il est là
    if (!msg.type.startsWith('friend-') && msg.type !== 'presence') return
    switch (msg.type) {
      case 'friend-request':
        if (cur?.status === 'friend') {
          await this.tell(from, { type: 'friend-accept' }) // il a perdu notre acceptation
        } else if (cur?.status === 'pending-out') {
          this.setStatus(from, 'friend') // demandes croisées
          this.persist()
          await this.tell(from, { type: 'friend-accept' })
        } else if (!cur) {
          this.setStatus(from, 'pending-in')
          this.persist()
          this.seen.set(from, Date.now())
          await this.tell(from, { type: 'presence', reply: false }) // « je suis là » : il me voit en ligne
        }
        break
      case 'friend-accept':
        if (cur?.status === 'pending-out') {
          this.setStatus(from, 'friend')
          this.persist()
        }
        break
      case 'friend-decline':
        if (cur?.status === 'pending-out') {
          this.drop(from)
          this.persist()
        }
        break
      case 'friend-remove':
        if (cur) {
          this.drop(from)
          this.online.delete(from)
          this.persist()
        }
        break
      case 'presence':
        if (!cur || this.served) break // on ne montre que nos contacts
        this.online.add(from)
        this.emit()
        if (msg.reply) await this.tell(from, { type: 'presence', reply: false })
        await this.flush(from)
        break
    }
  }
}
