// Tour de Combat à deux : ma « réplique » du combat et sa surveillance.
// Celui qui fait autorité envoie une empreinte de son simulateur à chaque point du combat, et son résultat. L'autre compare au même point :
// écart = il rejoue une fois tout le combat (graine + journal) ; encore un écart = il affiche la vue envoyée par l'autorité, qui fait foi.
// Sa réplique continue quand même à suivre le journal : elle reprend la main si l'autorité disparaît.
import type { BattleView } from '@shared/battle'
import type { LinkMsg } from '@shared/coop/towerLinkNet'
import type { LinkUpdate } from '@shared/towerLink'
import type { StoredMon } from '@shared/mon'
import { SILENCE_MS, TowerLinkPairing } from './towerLinkPairing'

export abstract class TowerLinkSync extends TowerLinkPairing {
  protected gen = 0 // numéro de réplique : les empreintes d'une réplique abandonnée sont ignorées
  protected live = false // ma réplique est créée : elle peut recevoir les choix
  protected fed = 0 // choix du journal déjà donnés à ma réplique
  protected marks: number[] = []
  protected won: boolean | undefined // résultat de ma réplique
  protected hostMarks: number[] = []
  protected hostWon: boolean | undefined
  protected replayed = false
  protected relayed = false // invité : j'affiche la vue de l'autorité
  protected relaying = false // autorité : l'autre affiche ma vue
  protected viewN = 0
  protected ownView: BattleView | null = null // vue de ma réplique
  protected held: BattleView | null = null // fin de combat en attente du résultat de l'autorité
  protected progress = 0

  protected get mine(): 0 | 2 {
    return this.authority ? 0 : 2
  }
  protected get boss(): boolean {
    return this.authority || this.solo
  }
  protected get follower(): boolean {
    return !this.boss
  }
  protected clearSync(): void {
    this.live = this.replayed = this.relayed = this.relaying = false
    this.fed = this.viewN = 0
    this.marks = []
    this.hostMarks = []
    this.won = this.hostWon = undefined
    this.ownView = this.held = null
  }

  // Lance ma réplique : celui qui fait autorité (ou qui reste seul) construit les équipes, l'invité les reçoit.
  protected async begin(given?: Pick<Extract<LinkMsg, { k: 'battle' }>, 'seed' | 'teams'>): Promise<void> {
    if (this.started) return
    this.started = true
    const sid = this.sid
    const teams = given?.teams ?? (await this.call<StoredMon[][] | null>({ op: 'build' }))
    if (sid !== this.sid) return
    if (!teams) return this.abort()
    const seed = given?.seed ?? Array.from({ length: 4 }, () => Math.floor(this.rand() * 0x10000))
    this.teams = { seed, teams }
    const me = this.mine
    const auto = this.boss ? [1, 3, ...(this.solo ? [2 - me] : [])] : []
    const names = [this.authority ? this.me : this.mate, 'A', this.authority ? this.mate : this.me, 'B']
    const g = ++this.gen
    this.live = false
    this.fed = 0
    this.marks = []
    this.won = undefined
    this.progress = this.now()
    const ok = await this.call<boolean>({ op: 'start', g, seed, teams, names, me, auto })
    if (sid !== this.sid || g !== this.gen) return
    if (!ok) return this.abort()
    this.live = true
    // l'ami a disparu pendant que la réplique se créait : l'ordinateur prend aussi sa place
    if (this.solo && auto.length < 3) void this.call({ op: 'auto', players: [1, 3, 2 - me] })
    if (this.authority && !this.solo) this.send({ k: 'battle', b: this.b, seed, teams })
    if (!this.authority) this.feed()
  }
  protected abstract abort(): void

  // Invité : donne à ma réplique les choix du journal pas encore joués.
  protected feed(): void {
    // `live` relu à chaque tour : un écart découvert pendant l'envoi arrête la réplique
    while (this.live && this.fed < this.log.length) {
      const e = this.log[this.fed++]
      void this.call({ op: 'act', player: e.p, action: e.a, live: false })
    }
  }

  protected update(u: LinkUpdate): void {
    if (this.phase !== 'battle' && u.kind !== 'mark') return
    if (u.kind === 'mark') {
      if (u.g !== this.gen) return
      this.marks[u.i] = u.h
      if (u.won !== undefined) this.won = u.won
      this.progress = this.now()
      if (this.authority && !this.solo) this.sendLog(this.log.length)
      else if (this.follower) this.check()
    } else if (u.kind === 'view') {
      this.ownView = u.view
      if (this.relayed && !this.solo) return
      // invité : jamais une fin de combat avant que l'autorité ait donné la sienne
      if (u.view.result && this.follower && this.hostWon === undefined) this.held = u.view
      else this.show(u.view)
    } else if (u.kind === 'mate') {
      if (this.relaying && !this.solo) this.send({ k: 'view', b: this.b, n: ++this.viewN, view: { ...u.view, log: u.view.log.slice(-20) } })
    } else if (this.authority && !this.solo) {
      this.log.push(u.entry)
      this.sendLog(this.log.length - 1)
    }
  }
  private show(view: BattleView): void {
    this.held = null
    this.view = view
    this.onChange()
  }
  protected sendLog(from: number): void {
    if (this.solo) return
    this.send({ k: 'log', b: this.b, from, c: this.lastC, entries: this.log.slice(from), marks: this.marks.slice(), ...(this.won === undefined ? {} : { won: this.won }) })
  }

  // Invité : journal, empreintes et résultat reçus de l'autorité.
  protected hostLog(m: Extract<LinkMsg, { k: 'log' }>): void {
    if (m.from > this.log.length) return // trou : la prochaine demande le comblera
    this.log.push(...m.entries.slice(this.log.length - m.from))
    if (m.marks.length >= this.hostMarks.length) this.hostMarks = m.marks
    if (m.won !== undefined) this.hostWon = m.won
    this.feed()
    this.check()
  }

  private check(): void {
    if (!this.live || this.relayed || this.solo) return
    const n = Math.min(this.marks.length, this.hostMarks.length)
    let off = false
    for (let i = 0; i < n; i++) off ||= this.marks[i] !== this.hostMarks[i]
    if (this.hostWon !== undefined) off ||= this.won === undefined ? this.marks.length >= this.hostMarks.length : this.won !== this.hostWon
    if (off) return this.diverge()
    if (this.held && this.hostWon !== undefined && this.won !== undefined) this.show(this.held)
  }
  private diverge(): void {
    this.held = null
    if (!this.replayed && this.teams) {
      this.replayed = true
      this.started = false
      void this.begin(this.teams)
      return
    }
    this.relayed = true
    this.send({ k: 'desync', b: this.b })
  }
  // Invité : réplique restée en arrière sans avancer (bloquée sur un choix impossible chez elle).
  protected watch(): void {
    if (this.follower && this.live && !this.relayed && this.hostMarks.length > this.marks.length && this.now() - this.progress > SILENCE_MS) this.diverge()
  }

  protected relayAsked(): void {
    this.relaying = true
    void this.call({ op: 'relay' })
  }
  protected async relayView(m: Extract<LinkMsg, { k: 'view' }>): Promise<void> {
    if (!this.relayed || this.solo || m.n <= this.viewN || this.phase !== 'battle') return
    this.viewN = m.n
    const b = this.b
    const view = await this.call<BattleView>({ op: 'localize', view: m.view })
    if (b === this.b && m.n === this.viewN && !this.solo && this.phase === 'battle') this.show(view)
  }
  // L'autorité a disparu : ma réplique reprend la main.
  protected takeOver(): void {
    this.feed()
    const own = this.held ?? (this.relayed ? this.ownView : null)
    this.relayed = false
    if (own) this.show(own)
  }
}
