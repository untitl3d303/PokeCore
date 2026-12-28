// Lien entre les deux parties d'un même PC (2J scindé, « Ensemble ») : passe par l'application, jamais par Internet.
import { isValidUsername, normalizeUsername, parseNetMessage, type NetMessage } from '@shared/coop/netProtocol'

export interface MateBridge {
  post: (data: unknown) => void // vers l'autre page (perdu si elle n'est pas encore là)
  listen: (cb: (data: unknown) => void) => () => void
}
// L'un des deux part chez quelqu'un (ou revient au salon commun) : l'autre suit.
export type MateOrder = { type: 'join'; host: string; groupId?: string; save?: string; ids?: string[] } | { type: 'arena'; host: string } | { type: 'home' }

interface Packet {
  hello?: string
  ask?: boolean
  msg?: unknown
  order?: MateOrder
}

export class MateLink {
  mate = '' // nom de l'autre joueur ('' = pas encore là)
  onMessage: ((from: string, msg: NetMessage) => void) | null = null
  onChange: ((mate: string, before: string) => void) | null = null
  onOrder: ((o: MateOrder) => void) | null = null
  private off: () => void
  private waiting = new Set<(mate: string) => void>()

  constructor(public me: string, private bridge: MateBridge) {
    this.off = bridge.listen((d) => this.receive((d ?? {}) as Packet))
    // celle des deux pages qui arrive la dernière reçoit la réponse : l'ordre n'a pas d'importance
    this.post({ hello: me, ask: true })
  }

  private post(p: Packet): void {
    this.bridge.post(p)
  }

  private receive(p: Packet): void {
    if (typeof p.hello === 'string') {
      const n = normalizeUsername(p.hello)
      if (!isValidUsername(n) || n === this.me) return
      if (p.ask) this.post({ hello: this.me })
      if (n !== this.mate) this.setMate(n)
      this.waiting.forEach((f) => f(n))
      this.waiting.clear()
      return
    }
    if (!this.mate) return
    if (p.order) this.onOrder?.(p.order)
    const msg = p.msg === undefined ? null : parseNetMessage(p.msg)
    if (msg) this.onMessage?.(this.mate, msg)
  }

  private setMate(n: string): void {
    const before = this.mate
    this.mate = n
    this.onChange?.(n, before)
  }

  // Attend l'autre page ; '' si elle ne vient pas.
  ready(ms = 30000): Promise<string> {
    if (this.mate) return Promise.resolve(this.mate)
    return new Promise((ok) => {
      const timer = setTimeout(() => ok(''), ms)
      this.waiting.add((n) => {
        clearTimeout(timer)
        ok(n)
      })
    })
  }

  send(msg: NetMessage): void {
    this.post({ msg })
  }
  order(o: MateOrder): void {
    this.post({ order: o })
  }
  // L'autre partie s'est fermée.
  close(): void {
    this.off()
    if (this.mate) this.setMate('')
  }
}
