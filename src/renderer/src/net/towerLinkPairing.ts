// Tour de Combat à deux : invitation de l'ami et rendez-vous au guichet (la suite, combats et absences, est dans towerLinkService).
import type { BattleAction, BattleView } from '@shared/battle'
import { normalizeUsername, type NetMessage } from '@shared/coop/netProtocol'
import { parseLinkMsg, type LinkEntry, type LinkMsg, type LinkReady } from '@shared/coop/towerLinkNet'
import { LINKUP, STAND, type LinkCheck, type LinkRequest, type LinkUpdate } from '@shared/towerLink'
import type { StoredMon } from '@shared/mon'
import type { CrushIo } from './berryCrushService'

export interface TowerLinkApi {
  call: (req: LinkRequest) => Promise<unknown>
  onUpdate: (cb: (u: LinkUpdate) => void) => () => void
}
export type ChooseResult = 'ok' | 'alone' | 'cancel' | 'refused'
export interface LinkSnap {
  phase: 'idle' | 'choose' | 'asking' | 'waiting' | 'battle' | 'stand'
  mate: string
  mates: string[] // phase « choose » : amis du salon
  invite: string | null // invitation reçue, pas encore répondue
  view: BattleView | null
  solo: boolean // l'ami a disparu
  notice: string // ami parti ou défi annulé avant la liaison : son nom, quelques secondes
}

export const SILENCE_MS = 20_000
export const WAIT_MS = 5 * 60_000 // rendez-vous au guichet
export const PING_MS = 2_000
const NOTICE_MS = 6_000

export type Body<T> = T extends unknown ? Omit<T, 'type' | 'sid'> : never

export abstract class TowerLinkPairing {
  readonly me: string
  protected sid = 0
  protected mate = ''
  protected accepted = false // l'ami a dit oui
  protected linked = false // défi en cours
  protected ended = false
  protected authority = false
  protected solo = false
  protected heard = 0
  protected pinged = 0
  protected invite: { from: string; sid: number } | null = null
  protected phase: LinkSnap['phase'] = 'idle'
  protected view: BattleView | null = null
  protected own: LinkReady | null = null
  protected mateReady: LinkReady | null = null
  protected planning = false
  protected go: LinkMsg | null = null
  protected deadline = 0
  // combat en cours
  protected b = 0
  protected started = false
  protected teams: { seed: number[]; teams: StoredMon[][] } | null = null
  protected early: Extract<LinkMsg, { k: 'battle' }> | null = null
  protected log: LinkEntry[] = []
  protected c = 0
  protected lastC = 0
  protected pending: { c: number; a: BattleAction } | null = null
  protected theirStand: { b: number; retire: boolean } | null = null
  protected myStand: { b: number; retire: boolean } | null = null
  protected atCounter = false // le script du guichet est en cours, liaison pas encore faite
  private notice = ''
  private noticeAt = 0
  private awake = false
  // promesses attendues par le script
  protected onPick: ((r: ChooseResult) => void) | null = null
  protected onReady: ((r: { code: number; n: number }) => void) | null = null
  protected onBattle: ((won: boolean) => void) | null = null
  protected onStand: ((r: number) => void) | null = null
  protected offs: (() => void)[]

  constructor(
    protected io: CrushIo,
    protected api: TowerLinkApi,
    protected onChange: () => void = () => undefined,
    protected now: () => number = Date.now,
    protected rand: () => number = Math.random
  ) {
    this.me = normalizeUsername(io.me)
    this.offs = [
      io.listen((from, raw) => {
        const who = normalizeUsername(from)
        const m = who !== this.me && this.others().includes(who) ? parseLinkMsg(raw) : null
        if (m) this.receive(who, m)
      }),
      api.onUpdate((u) => this.update(u))
    ]
  }

  // le combat et l'absence sont traités par TowerLinkService
  protected abstract receive(who: string, m: LinkMsg): void
  protected abstract update(u: LinkUpdate): void
  protected abstract mateGone(): void

  snap(): LinkSnap {
    return { phase: this.phase, mate: this.mate, mates: this.others(), invite: this.invite?.from ?? null, view: this.view, solo: this.solo, notice: this.notice }
  }
  protected others(): string[] {
    return this.io.order().map(normalizeUsername).filter((n) => n !== this.me)
  }
  protected send(body: Body<LinkMsg>, to = this.mate, sid = this.sid): void {
    if (to && sid) this.io.send(to, { type: 'tower', sid, ...body } as unknown as NetMessage)
  }
  protected set(phase: LinkSnap['phase']): void {
    this.phase = phase
    // fenêtre réduite pendant le défi : ses minuteries ne doivent pas ralentir (l'ami nous croirait partis)
    const on = phase !== 'idle' || (this.linked && !this.ended)
    if (on !== this.awake) {
      this.awake = on
      void this.call({ op: 'awake', on }).catch(() => undefined)
    }
    this.onChange()
  }
  protected call<T>(req: LinkRequest): Promise<T> {
    return this.api.call(req) as Promise<T>
  }

  protected warn(who: string): void {
    this.notice = who
    this.noticeAt = this.now()
    this.onChange()
  }
  protected fade(): void {
    if (this.notice && this.now() - this.noticeAt > NOTICE_MS) this.warn('')
  }
  // Fin d'un script : parti du guichet (« non » à la sauvegarde...) avant la liaison, l'ami est prévenu tout de suite.
  scriptDone(): void {
    const left = this.atCounter && !this.linked && !!this.mate
    this.atCounter = false
    if (left) this.leave()
  }

  // Oublie le défi précédent (et libère tout ce qui attendait).
  protected reset(): void {
    const [p, r, b, s] = [this.onPick, this.onReady, this.onBattle, this.onStand]
    this.onPick = this.onReady = this.onBattle = this.onStand = null
    this.sid = 0
    this.mate = ''
    this.accepted = this.linked = this.ended = this.authority = this.solo = this.started = this.planning = this.atCounter = false
    this.own = this.mateReady = null
    this.go = this.early = this.teams = this.pending = this.theirStand = this.myStand = null
    this.view = null
    this.b = 0
    this.log = []
    p?.('cancel')
    r?.({ code: LINKUP.FAILED, n: 0 })
    b?.(false)
    s?.(STAND.MATE_RETIRE)
    this.set('idle')
  }
  // Je renonce (annulation, sortie du jeu) : l'ami est prévenu.
  leave(): void {
    if (this.mate) this.send({ k: 'bye' })
    if (this.linked) void this.call({ op: 'stop' }).catch(() => undefined)
    this.reset()
  }
  close(): void {
    this.leave()
    this.offs.forEach((f) => f())
  }

  // --- 1. choisir l'ami ---
  choose(): Promise<ChooseResult> {
    if (this.linked) this.reset()
    if (this.accepted && this.others().includes(this.mate)) {
      this.atCounter = true
      return Promise.resolve('ok')
    }
    this.reset()
    this.atCounter = true
    if (this.others().length === 0) return Promise.resolve('alone')
    return new Promise((resolve) => {
      this.onPick = resolve
      this.set('choose')
    })
  }
  protected picked(r: ChooseResult): void {
    const f = this.onPick
    this.onPick = null
    this.set('idle')
    f?.(r)
  }
  pick(name: string | null): void {
    if (this.phase !== 'choose') return
    if (!name) return this.picked('cancel')
    if (this.invite?.from === name) {
      this.respond(true)
      return this.picked('ok')
    }
    this.mate = name
    this.sid = 1 + Math.floor(this.rand() * 0x7ffffffe)
    this.heard = this.now()
    this.deadline = this.now() + WAIT_MS
    this.send({ k: 'ask' })
    this.set('asking')
  }
  // Réponse à l'invitation reçue.
  respond(yes: boolean): void {
    const inv = this.invite
    if (!inv) return
    this.invite = null
    if (!yes) {
      this.send({ k: 'answer', yes: false }, inv.from, inv.sid)
      return this.onChange()
    }
    if (this.linked) this.reset()
    this.mate = inv.from
    this.sid = inv.sid
    this.accepted = true
    this.heard = this.now()
    this.send({ k: 'answer', yes: true })
    this.onChange()
  }
  cancel(): void {
    if (this.phase === 'choose') return this.picked('cancel')
    if (this.phase === 'asking' || this.phase === 'waiting') return this.leave()
    if (this.phase === 'stand') this.mateGone() // « ne plus attendre »
  }

  // --- 2. rendez-vous au guichet ---
  async ready(): Promise<{ code: number; n: number }> {
    const failed = { code: LINKUP.FAILED, n: 0 }
    if (!this.accepted) return failed
    const own = await this.call<LinkReady | null>({ op: 'ready' })
    if (!own || !this.accepted) return failed
    this.own = own
    this.deadline = this.now() + WAIT_MS
    this.heard = this.now()
    return new Promise((resolve) => {
      this.onReady = resolve
      this.set('waiting')
      this.send({ k: 'ready', ...own })
      void this.plan()
    })
  }
  protected isAuthority(): boolean {
    return this.io.order().map(normalizeUsername).find((n) => n === this.me || n === this.mate) === this.me
  }
  protected linkedNow(code: number, n: number): void {
    const f = this.onReady
    this.onReady = null
    if (code === LINKUP.SUCCESS) {
      this.linked = true
      this.atCounter = false
      this.set('idle')
      f?.({ code, n })
    } else {
      this.reset()
      f?.({ code, n })
    }
  }
  protected async plan(): Promise<void> {
    const { own, mateReady, sid } = this
    if (!own || !mateReady || !this.onReady || this.planning || !this.isAuthority()) return
    this.planning = true
    const r = await this.call<LinkCheck>({ op: 'plan', mate: mateReady })
    if (sid !== this.sid || !this.onReady) return
    if (!r.ok) {
      this.send({ k: 'fail', code: r.code, n: r.n })
      return this.linkedNow(r.code, r.n)
    }
    const ok = await this.call<boolean>({ op: 'link', plan: r.plan, mate: mateReady, name: this.mate, authority: true })
    if (sid !== this.sid || !this.onReady) return
    if (!ok) return this.linkedNow(LINKUP.FAILED, 0)
    this.authority = true
    this.go = { type: 'tower', sid, k: 'go', ...r.plan }
    this.send({ k: 'go', ...r.plan })
    this.linkedNow(LINKUP.SUCCESS, 0)
  }

  protected asked(who: string, sid: number): void {
    if (who === this.mate && sid === this.sid) {
      if (this.accepted) this.send({ k: 'answer', yes: true })
      return
    }
    // chacun a invité l'autre : un seul numéro est gardé (celui du plus petit nom)
    if (who === this.mate && this.phase === 'asking') {
      if (who < this.me) {
        this.sid = sid
        this.accepted = true
        this.send({ k: 'answer', yes: true })
        this.picked('ok')
      }
      return
    }
    if (who === this.mate && this.mate) {
      // il repart de zéro (jeu relancé) : l'ancien défi n'existe plus chez lui
      if (this.linked) this.mateGone()
      else this.reset()
    } else if (this.mate && !this.ended) return this.send({ k: 'answer', yes: false }, who, sid)
    if (this.invite?.from === who && this.invite.sid === sid) return
    this.invite = { from: who, sid }
    this.onChange()
  }
}
