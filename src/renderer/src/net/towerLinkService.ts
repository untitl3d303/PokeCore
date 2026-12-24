// Tour de Combat à deux joueurs, côté salon : invitation, rendez-vous au guichet (towerLinkPairing), combats, « on continue ? ».
// Celui qui fait autorité (hôte du salon s'il joue, sinon le premier nom) tire les adversaires et ordonne les choix ; chaque écran rejoue
// le même combat. Personne n'est bloqué : ami parti ou muet = l'ordinateur prend ses commandes jusqu'à la fin du combat, puis le défi
// s'arrête au hall sans casser la série de celui qui reste.
import type { BattleAction } from '@shared/battle'
import type { NetMessage } from '@shared/coop/netProtocol'
import { LINK_STAGES, type LinkMsg } from '@shared/coop/towerLinkNet'
import { LINKUP, STAND, TURN_LIMIT_MS } from '@shared/towerLink'
import { PING_MS, SILENCE_MS } from './towerLinkPairing'
import { TowerLinkSync } from './towerLinkSync'

export { SILENCE_MS, WAIT_MS, type ChooseResult, type LinkSnap, type TowerLinkApi } from './towerLinkPairing'

export class TowerLinkService extends TowerLinkSync {
  // --- 3. combat (la réplique et sa surveillance : towerLinkSync) ---
  async battle(): Promise<boolean> {
    if (!this.linked) return false
    const sid = this.sid
    const b = await this.call<number>({ op: 'num' })
    if (sid !== this.sid) return false
    Object.assign(this, { b, started: false, teams: null, log: [], c: 0, lastC: 0, pending: null, view: null }) // les « stand » restent : l'ami peut redemander le mien
    this.clearSync()
    return new Promise((resolve) => {
      this.onBattle = resolve
      this.set('battle')
      if (this.boss) void this.begin()
      else if (this.early?.b === b) void this.begin(this.early)
      else this.send({ k: 'ping', b, have: -1 })
    })
  }
  protected abort(): void {
    const f = this.onBattle
    this.onBattle = null
    this.ended = true
    this.set('idle')
    f?.(false)
  }
  act(a: BattleAction): void {
    if (this.phase !== 'battle' || !this.view || this.view.result || !this.started) return
    if (this.boss) {
      void this.hostAct(this.mine, a)
      return
    }
    if (this.pending) return
    this.pending = { c: ++this.c, a }
    this.send({ k: 'act', b: this.b, c: this.pending.c, a })
  }
  protected async hostAct(player: number, action: BattleAction): Promise<void> {
    const b = this.b
    const ok = await this.call<boolean>({ op: 'act', player, action, live: true })
    if (b !== this.b) return
    if (ok) this.log.push({ p: player, a: action })
    this.sendLog(ok ? this.log.length - 1 : this.log.length)
  }
  // Le joueur ferme l'écran du résultat : le script reprend.
  closeBattle(): void {
    if (this.phase !== 'battle' || !this.view?.result) return
    const f = this.onBattle
    this.onBattle = null
    const won = this.view.result === 'win'
    if (!won || this.b >= LINK_STAGES - 1) this.ended = true
    this.set('idle')
    f?.(won)
  }

  // --- 4. continuer ou abandonner ---
  stand(retire: boolean): Promise<number> {
    if (!this.linked || this.solo) return Promise.resolve(retire ? STAND.I_RETIRE : STAND.MATE_RETIRE)
    this.myStand = { b: this.b, retire }
    return new Promise((resolve) => {
      this.onStand = resolve
      this.set('stand')
      this.send({ k: 'stand', b: this.b, retire })
      this.settle()
    })
  }
  protected settle(): void {
    const [f, a, z] = [this.onStand, this.myStand, this.theirStand]
    if (!f || !a || !z || a.b !== z.b) return
    this.onStand = null
    const r = a.retire && z.retire ? STAND.BOTH_RETIRE : z.retire ? STAND.MATE_RETIRE : a.retire ? STAND.I_RETIRE : STAND.CONTINUE
    if (r !== STAND.CONTINUE) this.ended = true
    this.set('idle')
    f(r)
  }

  // --- absence ---
  protected mateGone(): void {
    if (!this.mate || this.solo || this.ended) return
    if (!this.linked) {
      // avant le défi : tout s'annule, et le joueur est prévenu
      const who = this.mate
      this.reset()
      this.warn(who)
      return
    }
    this.solo = true
    void this.call({ op: 'orphan' }).catch(() => undefined)
    if (this.phase === 'battle') {
      const other = 2 - this.mine
      if (!this.started) void this.begin(this.early?.b === this.b ? this.early : undefined)
      else void this.call({ op: 'auto', players: [1, 3, other] })
      if (!this.authority) this.takeOver()
      if (this.pending) void this.hostAct(this.mine, this.pending.a)
      this.pending = null
    }
    const f = this.onStand
    this.onStand = null
    if (f) {
      this.ended = true
      this.phase = 'idle'
    }
    this.onChange()
    f?.(this.myStand?.retire ? STAND.I_RETIRE : STAND.MATE_RETIRE)
  }

  // Environ une fois par seconde.
  tick(): void {
    const t = this.now()
    this.fade()
    if (!this.mate || this.solo) return
    if (!this.others().includes(this.mate)) return this.mateGone()
    if (this.phase === 'asking' || this.phase === 'waiting') {
      if (t > this.deadline) return this.leave()
      if (this.phase === 'asking') this.send({ k: 'ask' })
      else if (this.own) this.send({ k: 'ready', ...this.own })
      // tant qu'il n'est pas arrivé au guichet, l'ami n'envoie rien : seule sa sortie du salon compte
      return
    }
    if (!this.linked || this.ended) return
    if (t - this.heard > SILENCE_MS) return this.mateGone()
    if (t - this.pinged >= PING_MS) {
      this.pinged = t
      this.send({ k: 'ping', b: this.b, have: this.boss ? 0 : this.started ? this.log.length : -1 })
      if (this.phase === 'battle') {
        this.watch()
        if (this.relayed) this.send({ k: 'desync', b: this.b })
      }
      if (this.phase === 'battle' && this.pending) this.send({ k: 'act', b: this.b, c: this.pending.c, a: this.pending.a })
      if (this.phase === 'stand' && this.myStand) this.send({ k: 'stand', ...this.myStand })
      if (this.phase === 'battle' && this.authority) void this.call({ op: 'stale', limit: TURN_LIMIT_MS })
    }
  }

  protected receive(who: string, m: LinkMsg): void {
    if (m.k === 'ask') return this.asked(who, m.sid)
    if (m.sid !== this.sid || who !== this.mate) {
      if (this.invite?.from === who && m.k === 'bye') {
        this.invite = null
        this.onChange()
      } else if (m.k === 'ping' || m.k === 'act' || m.k === 'stand') this.send({ k: 'bye' }, who, m.sid) // défi inconnu chez moi (jeu relancé)
      return
    }
    this.heard = this.now()
    switch (m.k) {
      case 'bye':
        return this.mateGone()
      case 'answer':
        if (this.phase !== 'asking') return
        if (!m.yes) {
          this.mate = ''
          this.sid = 0
          return this.picked('refused')
        }
        this.accepted = true
        return this.picked('ok')
      case 'ready':
        if (this.linked) {
          if (this.authority && this.go) this.io.send(who, this.go as unknown as NetMessage)
          return
        }
        if (!this.accepted) return
        this.mateReady = { lvl: m.lvl, gender: m.gender, team: m.team }
        void this.plan()
        return
      case 'fail':
        if (this.onReady && !this.isAuthority()) this.linkedNow(m.code, m.n)
        return
      case 'go': {
        if (!this.onReady || this.planning || this.isAuthority()) return
        this.planning = true
        const sid = this.sid
        const plan = { lvl: m.lvl, trainerIds: m.trainerIds, team: m.team, gender: m.gender }
        void this.call<boolean>({ op: 'link', plan, mate: { lvl: m.lvl, gender: m.gender, team: m.team }, name: who, authority: false }).then((ok) => {
          if (sid === this.sid && this.onReady) this.linkedNow(ok ? LINKUP.SUCCESS : LINKUP.FAILED, 0)
        })
        return
      }
      case 'battle':
        if (this.authority || this.solo) return
        this.early = m
        if (this.phase === 'battle' && m.b === this.b && !this.started) void this.begin(m)
        return
      case 'act':
        if (!this.authority || this.solo || m.b !== this.b || this.phase === 'idle' || m.c <= this.lastC) return
        this.lastC = m.c
        void this.hostAct(2, m.a)
        return
      case 'log':
        if (!this.boss && m.b === this.b && this.started) {
          if (this.pending && m.c >= this.pending.c) this.pending = null
          this.hostLog(m)
        }
        return
      case 'desync':
        if (this.authority && !this.solo && m.b === this.b) this.relayAsked()
        return
      case 'view':
        if (!this.authority && m.b === this.b) void this.relayView(m)
        return
      case 'ping':
        if (!this.authority || this.solo || m.b !== this.b || !this.teams) return
        if (m.have < 0) this.send({ k: 'battle', b: this.b, ...this.teams })
        else this.sendLog(Math.min(m.have, this.log.length))
        return
      case 'stand':
        this.theirStand = { b: m.b, retire: m.retire }
        if (!m.re && this.myStand?.b === m.b) this.send({ k: 'stand', ...this.myStand, re: true })
        this.settle()
        return
    }
  }
}
