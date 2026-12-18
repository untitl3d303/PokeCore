// Lien de l'Arène : le transport du jeu, en plus solide pendant un combat ou un tournoi.
// - message important perdu : renvoyé jusqu'à l'accusé de réception (les doublons sont ignorés à l'arrivée) ;
// - petite coupure : le joueur n'est déclaré parti qu'après ~50 s sans aucune nouvelle de lui.
import type { NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export const LINK = { tickMs: 4000 } // modifiable pour les tests
// Un lien direct qui meurt met jusqu'à ~30 s à se fermer avant que le relais prenne la suite : on attend plus longtemps.
const MAX_MISSES = 12 // essais sans réponse (comptés, pas chronométrés : une fenêtre réduite ralentit les minuteurs)
const MAX_TRIES = 60

interface Sealed {
  n?: number // numéro du message chez l'expéditeur
  s?: string // son lien (change s'il relance le jeu : les numéros repartent de 1)
  ack?: number // « reçu »
  ping?: 1 | 2 // 1 = « tu es là ? », 2 = « oui »
}
interface Waiting {
  msg: NetMessage
  slot: string | null // un message plus récent du même genre remplace l'ancien (vue du combat, état de la salle)
  tries: number
}
interface Peer {
  knows: boolean // sa version connaît ces accusés (sinon on ne renvoie rien : il jouerait deux fois le message)
  misses: number
  lost: boolean // lien fermé, on attend son retour
  out: Map<number, Waiting>
  from: string // dernier lien `s` vu chez lui
  seen: Set<number>
  slots: Map<string, number>
}

// Genre du message ; undefined : envoyé une seule fois (spectateurs, invitations, fermeture).
function slotOf(m: NetMessage): string | null | undefined {
  if (m.type === 'arena-state') return 'state'
  if (m.type === 'arena-msg') return null
  if (m.type !== 'arena-b') return undefined
  const b = m.m as { k?: string; id?: string } | undefined
  if (!b?.k || b.k === 'watch') return undefined
  return b.k === 'view' ? `view:${b.id}` : null
}

export class ArenaLink implements Transport {
  private peers = new Map<string, Peer>()
  private msgCbs = new Set<(from: string, msg: NetMessage) => void>()
  private closeCbs = new Set<(peer: string) => void>()
  private id = Math.random().toString(36).slice(2, 10)
  private seq = 0
  private shown = ''
  private offs: (() => void)[]
  private timer: ReturnType<typeof setInterval>

  constructor(
    private t: Transport,
    private busy: () => boolean, // combat ou tournoi en cours
    private needed: () => string[], // joueurs dont on a besoin
    private onTrouble: (names: string[]) => void = () => {},
    tickMs = LINK.tickMs
  ) {
    this.offs = [t.onMessage((f, m) => this.receive(f, m)), t.onPeerClose((p) => this.closed(p))]
    this.timer = setInterval(() => this.tick(), tickMs)
  }

  private peer(name: string): Peer {
    let p = this.peers.get(name)
    if (!p) this.peers.set(name, (p = { knows: false, misses: 0, lost: false, out: new Map(), from: '', seen: new Set(), slots: new Map() }))
    return p
  }

  send(to: string, msg: NetMessage): Promise<boolean> {
    const slot = slotOf(msg)
    if (slot === undefined) return this.t.send(to, msg)
    const p = this.peer(to)
    const n = ++this.seq
    const sealed = { ...msg, n, s: this.id } as unknown as NetMessage
    if (slot) for (const [k, w] of p.out) if (w.slot === slot) p.out.delete(k)
    p.out.set(n, { msg: sealed, slot, tries: 0 })
    return this.t.send(to, sealed)
  }

  private receive(from: string, msg: NetMessage): void {
    const { n, s, ack, ping } = msg as Sealed
    if (msg.type === 'arena-b' || msg.type === 'arena-msg' || msg.type === 'arena-state') {
      const p = this.peer(from)
      p.misses = 0
      p.lost = false
      this.trouble()
      if (typeof ack === 'number' || ping || typeof n === 'number') p.knows = true
      if (typeof ack === 'number') return void p.out.delete(ack)
      if (ping) {
        if (ping === 1) this.raw(from, { ping: 2 })
        return
      }
      if (typeof n === 'number') {
        this.raw(from, { ack: n })
        if (s !== p.from) {
          p.from = String(s)
          p.seen.clear()
          p.slots.clear()
        }
        if (p.seen.has(n)) return
        p.seen.add(n)
        if (p.seen.size > 400) p.seen.delete(p.seen.values().next().value as number)
        const slot = slotOf(msg)
        if (slot) {
          if (n < (p.slots.get(slot) ?? 0)) return // plus vieux que ce qui est déjà affiché
          p.slots.set(slot, n)
        }
      }
    }
    for (const cb of [...this.msgCbs]) cb(from, msg)
  }

  private raw(to: string, m: Sealed): void {
    void this.t.send(to, { type: 'arena-b', ...m } as NetMessage)
  }

  private closed(name: string): void {
    if (!this.busy() || !this.needed().includes(name)) return this.gone(name)
    const p = this.peer(name)
    if (p.lost) return
    p.lost = true
    p.misses = Math.max(p.misses, 1)
    this.trouble()
    this.raw(name, { ping: 1 }) // rouvre le lien si possible
  }

  private gone(name: string): void {
    this.peers.delete(name)
    this.trouble()
    for (const cb of [...this.closeCbs]) cb(name)
  }

  private tick(): void {
    const busy = this.busy()
    for (const name of this.needed()) {
      const p = this.peer(name)
      for (const [n, w] of p.out) {
        if (p.knows && w.tries > 0) void this.t.send(name, w.msg)
        if (++w.tries > MAX_TRIES) p.out.delete(n)
      }
      if (!busy && !p.lost) {
        p.misses = 0
        continue
      }
      if ((p.knows || p.lost) && ++p.misses > MAX_MISSES) {
        this.gone(name)
        continue
      }
      this.raw(name, { ping: 1 })
    }
    this.trouble()
  }

  // Joueurs sans nouvelles depuis deux essais, ou dont le lien s'est fermé.
  private trouble(): void {
    const names = [...this.peers].filter(([, p]) => p.lost || p.misses > 2).map(([n]) => n)
    const key = names.join()
    if (key === this.shown) return
    this.shown = key
    this.onTrouble(names)
  }

  connect(username: string): Promise<void> {
    return this.t.connect(username)
  }
  onMessage(cb: (from: string, msg: NetMessage) => void): () => void {
    this.msgCbs.add(cb)
    return () => this.msgCbs.delete(cb)
  }
  onPeerClose(cb: (peer: string) => void): () => void {
    this.closeCbs.add(cb)
    return () => this.closeCbs.delete(cb)
  }
  // Arrête la surveillance ; le transport du jeu reste connecté.
  disconnect(): void {
    clearInterval(this.timer)
    this.offs.forEach((f) => f())
    this.offs = []
    this.onTrouble([])
  }
}
