// Croque-Baies entre amis : qui est prêt, départ, partie tenue par l'hôte, résultats. Personne ne reste bloqué :
// départ, silence prolongé ou abandon annulent la partie (rien n'est retiré ni donné).
import { crushResults, newCrush, stepCrush, CRUSH_MIN, type CrushPage, type CrushResults, type CrushSim } from '@shared/berryCrush'
import type { CrushRules } from '@shared/berryCrushTypes'
import { cleanCrushMsg, crushSeats, type CrushMsg, type CrushSeat, type CrushTick } from '@shared/coop/berryCrushNet'
import type { NetMessage } from '@shared/coop/netProtocol'
import { normalizeUsername } from '@shared/coop/netProtocol'

export interface CrushIo {
  me: string
  order: () => string[] // joueurs du salon encore là, moi compris, hôte d'abord
  send: (to: string, msg: NetMessage) => void
  listen: (cb: (from: string, msg: NetMessage) => void) => () => void
}

export type CrushPhase = 'lobby' | 'play' | 'done' | 'cancelled'
export const ALIVE_EVERY = 60 // images
export const ASK_AFTER = 180
export const SILENCE_LIMIT = 900 // 15 s sans nouvelles : la partie est annulée
const TICK_EVERY = 6

export class CrushTable {
  readonly me: string
  phase: CrushPhase = 'lobby'
  ready: Record<string, number> = {} // amis prêts -> leur baie
  item = 0 // ma baie (0 = je n'attends pas)
  seats: CrushSeat[] = [] // joueurs de la partie en cours ou finie
  id = 0
  tick: CrushTick = { timer: 0, depth: 0, hit: 0, sync: false, sparkle: 0, big: false }
  hits = 0 // bits accumulés depuis la dernière lecture (images du coup)
  syncHit = false
  results: CrushResults | null = null
  rematch: string[] = [] // après une partie : joueurs attendus pour la suivante
  private sim: CrushSim | null = null
  private down: boolean[] = []
  private pressed: boolean[] = []
  private seqIn: number[] = []
  private quiet: number[] = [] // images sans nouvelles de chaque joueur (hôte) ou de l'hôte (les autres)
  private seq = 0
  private n = 0 // dernier tick envoyé / reçu
  private age = 0
  private held = false
  private gone = new Set<string>() // partis après la dernière partie
  private off: () => void

  constructor(
    private io: CrushIo,
    private rules: CrushRules,
    private onChange: () => void = () => undefined,
    private rand: () => number = () => Math.floor(Math.random() * 0x7ffffffe) + 1
  ) {
    this.me = normalizeUsername(io.me)
    this.off = io.listen((from, raw) => {
      if (raw.type !== 'crush') return
      const who = normalizeUsername(from)
      const m = who !== this.me && this.order().includes(who) ? cleanCrushMsg(raw) : null
      if (m) this.receive(who, m)
    })
  }

  private order(): string[] {
    return this.io.order().map(normalizeUsername)
  }
  private others(): string[] {
    return this.order().filter((n) => n !== this.me)
  }
  private send(msg: CrushMsg, to = this.others()): void {
    for (const p of to) if (p !== this.me) this.io.send(p, msg as unknown as NetMessage)
  }
  private mates(): string[] {
    return this.seats.map((s) => s.name).filter((n) => n !== this.me)
  }
  get authority(): string {
    return (this.phase === 'lobby' ? this.lobbySeats() : this.seats)[0]?.name ?? ''
  }
  get mySeat(): number {
    return this.seats.findIndex((s) => s.name === this.me)
  }
  lobbySeats(): CrushSeat[] {
    return crushSeats(this.me, this.item, this.ready, this.order())
  }
  canStart(): boolean {
    const s = this.lobbySeats()
    return this.phase === 'lobby' && !!this.item && s.length >= CRUSH_MIN && s[0].name === this.me
  }

  join(item: number): void {
    this.phase = 'lobby'
    this.item = item
    this.results = null
    this.send({ type: 'crush', k: 'join', item })
    this.autoStart()
    this.onChange()
  }
  // Je quitte : avant la partie, on m'enlève de la liste ; pendant, la partie est annulée pour tous.
  leave(): void {
    if (this.phase === 'play') {
      this.send({ type: 'crush', k: 'abort', id: this.id }, this.mates())
      this.cancel()
    } else if (this.item || this.rematch.length || this.phase === 'done') this.send({ type: 'crush', k: 'leave' })
    this.item = 0
    this.rematch = []
  }
  start(): void {
    if (!this.canStart()) return
    const seats = this.lobbySeats()
    const id = this.rand()
    this.send({ type: 'crush', k: 'go', id, seats }, seats.map((s) => s.name))
    this.begin(id, seats)
  }
  private autoStart(): void {
    if (!this.rematch.length || !this.canStart()) return
    if (this.rematch.every((n) => n === this.me || this.ready[n])) this.start()
  }
  private begin(id: number, seats: CrushSeat[]): void {
    this.id = id
    this.seats = seats
    this.phase = 'play'
    this.item = 0
    this.ready = {}
    this.rematch = []
    this.results = null
    this.gone.clear()
    this.tick = { timer: 0, depth: 0, hit: 0, sync: false, sparkle: 0, big: false }
    this.hits = 0
    this.down = seats.map(() => false)
    this.pressed = seats.map(() => false)
    this.seqIn = seats.map(() => 0)
    this.quiet = seats.map(() => 0)
    this.seq = 0
    this.n = 0
    this.age = 0
    this.held = false
    this.sim = seats[0].name === this.me ? newCrush(this.rules, seats.map((s) => s.item)) : null
    this.onChange()
  }
  private cancel(): void {
    this.phase = 'cancelled'
    this.sim = null
    this.item = 0
    this.rematch = []
    this.onChange()
  }

  // Mon bouton : appelé quand il change.
  key(down: boolean): void {
    if (this.phase !== 'play') return
    const press = down && !this.held
    this.held = down
    const i = this.mySeat
    if (this.sim) {
      this.down[i] = down
      if (press) this.pressed[i] = true
    } else this.send({ type: 'crush', k: 'key', id: this.id, seq: ++this.seq, down, press }, [this.seats[0].name])
  }

  // Une image (60 par seconde), tant que l'écran est ouvert.
  frame(): void {
    if (this.phase === 'lobby' && this.rematch.some((n) => !this.order().includes(n))) return this.cancel()
    if (this.phase !== 'play') return
    this.age++
    const order = this.order()
    if (this.seats.some((s) => !order.includes(s.name))) return this.abortAll()
    if (!this.sim) {
      if (this.age % ALIVE_EVERY === 0) this.send({ type: 'crush', k: 'alive', id: this.id }, [this.seats[0].name])
      const q = ++this.quiet[0]
      if (q % ASK_AFTER === 0) this.send({ type: 'crush', k: 'ask', id: this.id }, [this.seats[0].name])
      if (q >= SILENCE_LIMIT) this.abortAll()
      return
    }
    for (let i = 0; i < this.seats.length; i++) if (this.seats[i].name !== this.me && ++this.quiet[i] >= SILENCE_LIMIT) return this.abortAll()
    const sim = this.sim
    const f = stepCrush(sim, this.rules, this.pressed, this.down)
    this.pressed = this.pressed.map(() => false)
    this.tick = { timer: sim.timer, depth: sim.depth, hit: f.hit, sync: f.sync, sparkle: sim.sparkle, big: sim.big }
    if (f.hit) {
      this.hits |= f.hit
      this.syncHit = f.sync
    }
    if (f.hit || sim.timer % TICK_EVERY === 0) this.send({ type: 'crush', k: 'tick', id: this.id, n: ++this.n, ...this.tick }, this.mates())
    if (sim.done) this.finish(crushResults(sim, (this.rand() % 3) as CrushPage))
  }
  private abortAll(): void {
    this.send({ type: 'crush', k: 'abort', id: this.id }, this.mates())
    this.cancel()
  }
  private finish(res: CrushResults): void {
    this.results = res
    this.phase = 'done'
    this.send({ type: 'crush', k: 'end', id: this.id, res }, this.mates())
    this.onChange()
  }

  private receive(who: string, m: CrushMsg): void {
    if (m.k === 'join') {
      this.ready = { ...this.ready, [who]: m.item }
      if (this.item && !m.reply) this.send({ type: 'crush', k: 'join', item: this.item, reply: true }, [who])
      this.autoStart()
      return this.onChange()
    }
    if (m.k === 'leave') {
      const { [who]: _gone, ...rest } = this.ready
      this.ready = rest
      if (this.seats.some((x) => x.name === who)) this.gone.add(who)
      if (this.rematch.includes(who)) return this.cancel() // un membre abandonne : plus de revanche
      return this.onChange()
    }
    if (m.k === 'go') {
      // départ accepté seulement si j'attends, avec ma baie, et s'il vient du premier joueur
      if (this.phase !== 'lobby' || m.id === this.id || m.seats[0].name !== who) return
      if (m.seats.some((s) => s.name === this.me && s.item === this.item)) this.begin(m.id, m.seats)
      return
    }
    if (m.id !== this.id) return
    const seat = this.seats.findIndex((s) => s.name === who)
    if (seat < 0) return
    if (m.k === 'abort') {
      if (this.phase === 'play') this.cancel()
      return
    }
    if (this.seats[0].name === this.me) {
      this.quiet[seat] = 0
      if (m.k === 'ask' && this.results) this.send({ type: 'crush', k: 'end', id: this.id, res: this.results }, [who])
      else if (m.k === 'key' && this.sim && this.phase === 'play' && m.seq > this.seqIn[seat]) {
        this.seqIn[seat] = m.seq
        this.down[seat] = m.down
        if (m.press) this.pressed[seat] = true
      }
      return
    }
    if (seat !== 0 || this.phase !== 'play') return
    this.quiet[0] = 0
    if (m.k === 'tick' && m.n > this.n) {
      this.n = m.n
      this.tick = { timer: m.timer, depth: m.depth, hit: m.hit, sync: m.sync, sparkle: m.sparkle, big: m.big }
      if (m.hit) {
        this.hits |= m.hit
        this.syncHit = m.sync
      }
    } else if (m.k === 'end' && m.res.items.length === this.seats.length && m.res.items.every((it, i) => it === this.seats[i].item)) {
      this.results = m.res
      this.phase = 'done'
      this.onChange()
    }
  }

  // Après les résultats : « on rejoue ? » oui -> j'attends les mêmes joueurs avec une nouvelle baie.
  again(): void {
    if (this.phase !== 'done') return
    if (this.seats.some((s) => this.gone.has(s.name) || !this.order().includes(s.name))) return this.cancel()
    this.rematch = this.seats.map((s) => s.name)
    this.phase = 'lobby'
    this.results = null
    this.onChange()
  }

  close(): void {
    this.leave()
    this.off()
  }
}

// Le salon réel : transport + joueurs de la partie (hôte d'abord). Un lien coupé sort le joueur jusqu'à ce qu'il reparle.
export function liveIo(t: { send: (to: string, msg: NetMessage) => Promise<boolean>; onMessage: CrushIo['listen']; onPeerClose: (cb: (peer: string) => void) => () => void }, me: string, players: () => string[], host: () => string | undefined): CrushIo {
  const closed = new Set<string>()
  return {
    me,
    order: () => {
      const h = normalizeUsername(host() ?? '')
      const all = players().map(normalizeUsername).filter((n) => !closed.has(n))
      return [...all.filter((n) => n === h), ...all.filter((n) => n !== h).sort()]
    },
    send: (to, msg) => void t.send(to, msg),
    listen: (cb) => {
      const off = t.onMessage((from, msg) => {
        closed.delete(normalizeUsername(from))
        cb(from, msg)
      })
      const offClose = t.onPeerClose((p) => closed.add(normalizeUsername(p)))
      return () => (off(), offClose())
    }
  }
}
