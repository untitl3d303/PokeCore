import { normalizeUsername } from '@shared/coop/netProtocol'
import { cleanTradeMessage, isTradeType, txId, txOf, type TradeJournalView, type TradeMessage, type TradeOpRequest, type TradeResult } from '@shared/coop/tradeProtocol'
import { initialTrade, tradeStep, type TradeEvent, type TradeExec, type TradeState } from '@shared/coop/tradeState'
import { followerOnCommit, leaderAnswer, tradeSyncOut } from '@shared/coop/reconcile'
import type { Transport } from './transport'
import { tr } from '@shared/lang/tr'

const SYNC_MS = 8000 // relance de la réconciliation tant qu'il reste des échanges en attente
const CONTACT_MS = 3000 // un message de l'autre joueur (il est revenu) relance la réconciliation, au plus toutes les 3 s

// Branche la machine à états de l'échange (pure, @shared/coop/tradeState) sur le réseau et la sauvegarde,
// et termine les échanges coupés en route (journal sauvegardé, @shared/coop/reconcile).
// Une instance par partie coop (créée par game/TradeLayer).
export class TradeService {
  state: TradeState = initialTrade()
  journal: TradeJournalView = { pending: [], done: [] }
  notice: string | null = null // échange terminé ou annulé à la reconnexion
  private subs = new Set<() => void>()
  private offs: (() => void)[] = []
  private chain: Promise<unknown> = Promise.resolve()
  private lastSync = new Map<string, number>()
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    private t: Transport,
    private players: string[] | (() => string[]), // seuls les joueurs de la partie (arrivées comprises) peuvent proposer un échange
    private opts: { blocked: () => boolean; op: (req: TradeOpRequest) => Promise<TradeResult>; onResult?: (r: TradeResult) => void }
  ) {
    this.offs.push(
      t.onMessage((from, raw) => {
        this.contact(from)
        if (!isTradeType(raw.type)) return
        const msg = cleanTradeMessage(raw)
        if (msg) this.receive(from, msg)
      })
    )
    this.offs.push(t.onPeerClose((peer) => this.dispatch({ kind: 'peer-lost', peer })))
    this.timer = setInterval(() => this.syncAll(), SYNC_MS)
    void this.op({ op: 'journal' }).then(() => this.syncAll())
  }

  subscribe(cb: () => void): () => void {
    this.subs.add(cb)
    return () => this.subs.delete(cb)
  }
  private changed(): void {
    this.subs.forEach((f) => f())
  }

  // Étapes de sauvegarde une par une (jamais deux écritures du journal en même temps).
  private op(req: TradeOpRequest): Promise<TradeResult> {
    const p = this.chain.then(async () => {
      const r = await this.opts.op(req)
      if (r.journal) {
        this.journal = r.journal
        this.changed()
      }
      return r
    })
    this.chain = p.catch(() => undefined)
    return p
  }

  private send(to: string, msg: TradeMessage, lostIsGone = true): void {
    void this.t.send(to, msg).then((ok) => {
      // message non remis (l'autre a quitté) : comme une déconnexion
      if (!ok && lostIsGone) this.dispatch({ kind: 'peer-lost', peer: to })
    })
  }

  dispatch(ev: TradeEvent): void {
    const r = tradeStep(this.state, ev)
    const changed = r.s !== this.state
    this.state = r.s
    for (const o of r.out) this.send(o.to, o.msg)
    if (r.exec) void this.run(r.exec)
    if (changed) this.changed()
  }

  private async run(e: TradeExec): Promise<void> {
    const req: TradeOpRequest =
      e.op === 'prepare' || e.op === 'commit' ? { op: e.op, tx: e.tx, id: e.id, peer: e.peer, give: e.give!.uid, get: e.get!.mon } : { op: e.op, tx: e.tx }
    let res: TradeResult
    try {
      res = await this.op(req)
    } catch {
      // réponse perdue : le journal dit si l'étape a été écrite
      await this.op({ op: 'journal' }).catch(() => undefined)
      const written = e.op === 'prepare' || e.op === 'commit' ? this.journal.pending.some((p) => p.tx === e.tx) : this.journal.done.some((d) => d === e.tx || d === `!${e.tx}`)
      res = { ok: written, message: written ? '' : tr("L'échange a échoué.", 'The trade failed.') }
    }
    this.dispatch({ kind: 'executed', op: e.op, tx: e.tx, ok: res.ok, message: res.message })
    if (res.ok && (e.op === 'commit' || e.op === 'apply')) this.opts.onResult?.(res)
  }

  // --- Messages reçus ---
  private receive(from: string, msg: TradeMessage): void {
    const s = this.state
    const live = s.id === msg.id && s.peer === from
    switch (msg.type) {
      case 'trade-query': {
        // le suiveur demande si l'échange a eu lieu : je (meneur) fais foi
        const a = leaderAnswer(this.journal, msg.tx, live && s.leader ? { id: s.id, committing: s.phase === 'executing' } : null)
        if (a === 'wait') return
        if (a === 'abort' && live) this.dispatch({ kind: 'void', id: msg.id }) // il ne sera plus jamais décidé
        this.send(from, { type: a === 'commit' ? 'trade-commit' : 'trade-abort', id: msg.id, tx: msg.tx }, false)
        return
      }
      case 'trade-commit':
        return void this.syncApply(from, msg.tx)
      case 'trade-go':
        // « go » d'un échange qui n'est plus ouvert chez moi (coupure, redémarrage) : même chose qu'une décision
        if (live && !s.leader && (s.phase === 'open' || s.phase === 'cancelling')) break
        if (this.isPlayer(from) || this.journal.pending.some((p) => p.peer === from)) void this.syncApply(from, txOf(msg.id, msg.leaderRev, msg.followerRev))
        return
      case 'trade-abort':
        if (this.journal.pending.some((p) => p.tx === msg.tx && p.role === 'follower' && p.peer === from) && !(live && s.snap?.tx === msg.tx && (s.phase === 'open' || s.phase === 'cancelling' || s.phase === 'executing')))
          void this.op({ op: 'abort', tx: msg.tx }).then((r) => r.ok && this.say(r.message)).catch(() => undefined)
        return
      case 'trade-ack':
        if (this.journal.pending.some((p) => p.tx === msg.tx && p.role === 'leader' && p.peer === from)) void this.op({ op: 'ack', tx: msg.tx }).catch(() => undefined)
        return
    }
    if (!this.isPlayer(from)) return // seuls les joueurs du salon échangent en direct
    this.dispatch({ kind: 'recv', from, msg, blocked: this.opts.blocked() })
  }

  // Suiveur : décision du meneur reçue hors du déroulé normal -> appliquer (une fois), puis accuser réception.
  private async syncApply(from: string, tx: string): Promise<void> {
    if (followerOnCommit(this.journal, tx) === 'apply') {
      const s = this.state
      if (s.phase === 'executing' && s.execTx === tx) return // déjà en cours par le déroulé normal (il accusera réception)
      try {
        const r = await this.op({ op: 'apply', tx })
        if (r.ok) {
          this.say(tr(`Échange avec ${from} terminé à la reconnexion. ${r.message}`, `Trade with ${from} completed on reconnection. ${r.message}`))
          this.opts.onResult?.(r)
        } else if (!this.journal.done.includes(tx)) {
          if (r.message) this.say(r.message) // ex. équipe et PC pleins : réessayé plus tard
          return
        }
      } catch {
        return
      }
    }
    this.send(from, { type: 'trade-ack', id: txId(tx), tx }, false)
  }

  // noms comparés en minuscules (le réseau donne « bob », la liste du salon peut donner « Bob »)
  private isPlayer(from: string): boolean {
    const list = typeof this.players === 'function' ? this.players() : this.players
    const n = normalizeUsername(from)
    return list.some((p) => normalizeUsername(p) === n)
  }

  private say(text: string): void {
    this.notice = text
    this.changed()
  }

  // --- Réconciliation : à chaque contact avec un joueur avec qui j'ai un échange en attente ---
  private contact(from: string): void {
    if (!this.journal.pending.some((p) => p.peer === from)) return
    if (Date.now() - (this.lastSync.get(from) ?? 0) < CONTACT_MS) return
    this.syncTo(from)
  }

  private syncTo(peer: string): void {
    this.lastSync.set(peer, Date.now())
    const s = this.state
    const liveId = s.peer === peer && s.phase !== 'idle' && s.phase !== 'closed' ? s.id : null
    for (const m of tradeSyncOut(this.journal, peer, liveId)) this.send(peer, { type: m.type, id: txId(m.tx), tx: m.tx }, false)
  }

  // Réconciliation avec tous les joueurs concernés (minuteur, lancement, réseau revenu).
  syncNow(): void {
    this.syncAll()
  }

  private syncAll(): void {
    for (const peer of new Set(this.journal.pending.map((p) => p.peer))) this.syncTo(peer)
  }

  dismissNotice(): void {
    this.notice = null
    this.changed()
  }

  propose(peer: string): void {
    this.dispatch({ kind: 'propose', peer: normalizeUsername(peer), id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` })
  }

  stop(): void {
    // partie quittée en plein échange : l'autre voit « déconnecté » (ou l'annulation)
    if (this.state.phase !== 'executing') this.dispatch({ kind: 'cancel' })
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.offs.forEach((f) => f())
    this.offs = []
    this.subs.clear()
  }
}
