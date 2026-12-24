// Portes et barrières partagées : envoie mes ouvertures à l'hôte, reçoit celles des autres ; chez l'hôte, rassemble.
// Un rappel régulier répare un message perdu et passe l'état au nouvel hôte si l'ancien est parti.
import { cellKey, hostMech, MECH_MAX, parseMechMsg, type MechCell, type MechEntry, type MechMsg } from '@shared/coop/mechSync'
import type { NetMessage } from '@shared/coop/netProtocol'
import type { Transport } from './transport'

export const MECH_HELLO_MS = 2000

interface Local { room: string; remote: (cells: MechCell[]) => void }

export class MechSync {
  private store = new Map<string, MechEntry>() // cartes rassemblées (quand je suis l'hôte)
  private local: Local | null = null
  // gardés le temps de la partie, par carte : une porte ouverte par un autre le reste si je reviens
  private mine = new Map<string, Map<number, MechCell>>()
  private theirs = new Map<string, Map<number, MechCell>>()
  private off: () => void
  private timer: ReturnType<typeof setInterval>

  constructor(private t: Transport, private me: string, private host: () => string, private players: () => string[], private now: () => number = Date.now) {
    this.off = t.onMessage((from, msg) => this.handle(from, msg))
    this.timer = setInterval(() => this.hello(), MECH_HELLO_MS)
  }

  /** J'arrive sur une carte ; `remote` pose les cases ouvertes par les autres. */
  enter(room: string, remote: (cells: MechCell[]) => void): void {
    if (this.local && this.local.room !== room) this.post({ op: 'bye', room: this.local.room })
    this.local = { room, remote }
    const known = this.theirs.get(room)
    if (known?.size) remote([...known.values()])
    this.hello()
  }

  /** Un de mes scripts a ouvert des cases. */
  open(room: string, cells: MechCell[]): void {
    const m = this.of(this.mine, room)
    for (const c of cells) if (m.size < MECH_MAX || m.has(cellKey(c))) m.set(cellKey(c), c)
    if (this.local?.room === room) this.hello()
  }

  /** Case ouverte par un autre joueur : mes scripts ne la referment pas. */
  keptOpen(room: string, x: number, y: number): boolean {
    return !!this.theirs.get(room)?.has(cellKey({ x, y }))
  }

  hello(): void {
    const room = this.local?.room
    if (!room) return
    const cells = new Map([...(this.theirs.get(room) ?? []), ...(this.mine.get(room) ?? [])])
    this.post({ op: 'hello', room, cells: [...cells.values()].slice(0, MECH_MAX) })
  }

  private of(store: Map<string, Map<number, MechCell>>, room: string): Map<number, MechCell> {
    let m = store.get(room)
    if (!m) store.set(room, (m = new Map()))
    return m
  }

  private post(m: MechMsg): void {
    const host = this.host()
    if (host === this.me) this.arbitrate(this.me, m)
    else void this.t.send(host, { type: 'mech', m })
  }

  private arbitrate(from: string, m: MechMsg): void {
    for (const [to, reply] of hostMech(this.store, from, m, this.now()))
      if (to === this.me) this.apply(reply)
      else void this.t.send(to, { type: 'mech', m: reply })
  }

  private apply(m: MechMsg): void {
    const l = this.local
    if (!l || m.op !== 'state' || m.room !== l.room) return
    const mine = this.of(this.mine, l.room)
    const theirs = this.of(this.theirs, l.room)
    const fresh = m.cells.filter((c) => mine.get(cellKey(c))?.id !== c.id && theirs.get(cellKey(c))?.id !== c.id && (theirs.size < MECH_MAX || theirs.has(cellKey(c))))
    for (const c of fresh) theirs.set(cellKey(c), c)
    if (fresh.length) l.remote(fresh)
  }

  private handle(from: string, msg: NetMessage): void {
    if (msg.type !== 'mech' || !this.players().includes(from)) return
    const m = parseMechMsg(msg.m)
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
    this.mine.clear()
    this.theirs.clear()
  }
}

// Une seule partie à la fois (null en solo).
let current: MechSync | null = null
export function startMechSync(t: Transport, me: string, host: () => string, players: () => string[]): MechSync {
  current?.stop()
  current = new MechSync(t, me, host, players)
  return current
}
export const getMechSync = (): MechSync | null => current
export function stopMechSync(): void {
  current?.stop()
  current = null
}
