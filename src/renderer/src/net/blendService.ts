// Mixeur à baies entre amis : qui est prêt, départ commun, gestes des autres. Ouvert tant que l'écran du mixeur l'est.
import { normalizeUsername } from '@shared/coop/netProtocol'
import { blendRivals, blendSeats, cleanBlendMsg, type BlendMsg, type BlendSeat } from '@shared/coop/blendNet'
import type { Score } from '@shared/blenderAi'
import { getRoom, others } from './coopRoom'
import { getTransport } from './session'

export class BlendTable {
  ready: Record<string, number> = {} // amis prêts -> leur baie
  private item = 0 // ma baie (0 = je n'attends pas)
  private off: (() => void) | undefined
  readonly me = normalizeUsername(getRoom()?.me ?? '')

  constructor(private on: { change: () => void; go: (rivals: BlendSeat[]) => void; hit: (name: string, s: Score) => void }) {
    this.off = getTransport()?.onMessage((from, raw) => {
      if (raw.type !== 'blend') return
      const who = normalizeUsername(from)
      const m = others().includes(who) ? cleanBlendMsg(raw) : null
      if (m) this.receive(who, m)
    })
  }
  private send(msg: BlendMsg, to = others()): void {
    for (const p of to) void getTransport()?.send(p, msg)
  }
  private receive(who: string, m: BlendMsg): void {
    if (m.k === 'hit') return this.on.hit(who, m.s)
    if (m.k === 'join') {
      this.ready = { ...this.ready, [who]: m.item }
      if (this.item && !m.reply) this.send({ type: 'blend', k: 'join', item: this.item, reply: true }, [who])
    } else if (m.k === 'leave') {
      const { [who]: _gone, ...rest } = this.ready
      this.ready = rest
    } else if (this.item && m.seats.some((s) => s.name === who)) {
      const r = blendRivals(this.me, this.item, m.seats)
      if (r) return this.begin(r)
    }
    this.on.change()
  }
  private begin(rivals: BlendSeat[]): void {
    this.item = 0
    this.ready = {}
    this.on.go(rivals)
  }
  join(item: number): void {
    this.item = item
    this.send({ type: 'blend', k: 'join', item })
  }
  leave(): void {
    if (this.item) this.send({ type: 'blend', k: 'leave' })
    this.item = 0
  }
  seats(): BlendSeat[] {
    return blendSeats(this.me, this.item, this.ready)
  }
  // Le premier de la liste lance la machine pour tout le monde.
  canStart(): boolean {
    const s = this.seats()
    return !!this.item && s.length > 1 && s[0].name === this.me
  }
  start(): void {
    if (!this.canStart()) return
    const seats = this.seats()
    this.send({ type: 'blend', k: 'go', seats }, seats.map((s) => s.name).filter((n) => n !== this.me))
    this.begin(seats.filter((s) => s.name !== this.me))
  }
  hit(s: Score, to: string[]): void {
    this.send({ type: 'blend', k: 'hit', s }, to)
  }
  close(): void {
    this.leave()
    this.off?.()
  }
}
