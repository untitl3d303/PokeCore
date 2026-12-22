// Arène de Sinnoh partagée : envoie mes changements à l'hôte, reçoit l'état retenu ; chez l'hôte, arbitre.
// Un rappel régulier répare un message perdu et passe l'état au nouvel hôte si l'ancien est parti.
import { hostGym, parseGymMsg, sameShared, type GymEntry, type GymMsg, type GymShared } from '@shared/coop/gymSync'
import type { NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export const GYM_HELLO_MS = 2000

interface Local { room: string; rev: number; state: GymShared; remote: (s: GymShared) => void }

export class GymSync {
  private store = new Map<string, GymEntry>() // salles arbitrées (quand je suis l'hôte)
  private local: Local | null = null
  private off: () => void
  private timer: ReturnType<typeof setInterval>

  constructor(private t: Transport, private me: string, private host: () => string, private players: () => string[], private now: () => number = Date.now) {
    this.off = t.onMessage((from, msg) => this.handle(from, msg))
    this.timer = setInterval(() => this.hello(), GYM_HELLO_MS)
  }

  /** J'entre dans une salle avec l'état de départ ; `remote` reçoit ce que les autres changent. */
  enter(room: string, state: GymShared, remote: (s: GymShared) => void): void {
    this.local = { room, rev: 0, state, remote }
    this.hello()
  }

  leave(room: string): void {
    if (this.local?.room !== room) return
    this.local = null
    this.post({ op: 'bye', room })
  }

  /** Mon action a changé la salle. */
  act(state: GymShared): void {
    const l = this.local
    if (!l || sameShared(l.state, state)) return
    const rev = l.rev
    l.rev++
    l.state = state
    this.post({ op: 'act', room: l.room, rev, state })
  }

  hello(): void {
    const l = this.local
    if (l) this.post({ op: 'hello', room: l.room, rev: l.rev, state: l.state })
  }

  private post(m: GymMsg): void {
    const host = this.host()
    if (host === this.me) this.arbitrate(this.me, m)
    else void this.t.send(host, { type: 'gym', m })
  }

  private arbitrate(from: string, m: GymMsg): void {
    for (const [to, reply] of hostGym(this.store, from, m, this.now()))
      if (to === this.me) this.apply(reply)
      else void this.t.send(to, { type: 'gym', m: reply })
  }

  private apply(m: GymMsg): void {
    const l = this.local
    if (!l || m.op !== 'state' || m.room !== l.room || (!m.force && m.rev < l.rev)) return
    l.rev = m.rev
    if (sameShared(l.state, m.state)) return
    l.state = m.state
    l.remote(m.state)
  }

  private handle(from: string, msg: NetMessage): void {
    if (msg.type !== 'gym' || !this.players().includes(from)) return
    const m = parseGymMsg(msg.m)
    if (!m) return
    if (m.op === 'state') {
      if (from === this.host()) this.apply(m)
    } else if (this.host() === this.me) this.arbitrate(from, m)
  }

  stop(): void {
    clearInterval(this.timer)
    this.off()
    this.local = null
    this.store.clear()
  }
}

// Une seule partie à la fois (null en solo).
let current: GymSync | null = null
export function startGymSync(t: Transport, me: string, host: () => string, players: () => string[]): GymSync {
  current?.stop()
  current = new GymSync(t, me, host, players)
  return current
}
export const getGymSync = (): GymSync | null => current
export function stopGymSync(): void {
  current?.stop()
  current = null
}
