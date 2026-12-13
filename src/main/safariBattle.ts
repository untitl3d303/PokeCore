// Combat du Parc Safari : le joueur n'envoie pas de monstre ; il lance une Safari Ball, un APPÂT ou une PIERRE, ou fuit.
// Règles de la ROM : src/shared/safari.ts. Le monstre sauvage décide de fuir avant l'action du joueur (IA 0x80C942C).
import { noteWildFled } from './shinyHunt'
import { msg } from './gameLang'
import { attemptCatch, type Rng } from '@shared/catch'
import type { BattleMon, BattleResult, BattleView, SafariAct } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { fleeRoll, safariCatchRate, startFactors, throwBait, throwRock, watch, type SafariState } from '@shared/safari'
import type { SafariTexts } from '@shared/safariData'

export interface SafariSetup {
  foe: StoredMon
  foeMon: BattleMon // nom français, niveau, PV pleins, n° de dex
  catchRate: number
  fleeRate: number
  balls: number
  player: string // nom du joueur ({PLAYER})
  texts: SafariTexts
}

export class SafariBattle {
  private view: BattleView
  private state: SafariState
  private seq = 0
  private animId = 0
  private balls: number
  rng: Rng = Math.random
  rule: () => string | null = () => null // Nuzlocke : raison d'interdire la Safari Ball (null = permis)

  constructor(
    private setup: SafariSetup,
    private onUpdate: (v: BattleView) => void,
    private onBalls: (balls: number) => Promise<void>, // balle lancée : nouveau compte, écrit dans la sauvegarde
    private onFinish: (result: BattleResult, captured?: StoredMon) => void
  ) {
    this.balls = setup.balls
    this.state = startFactors(setup.catchRate, setup.fleeRate)
    this.view = {
      turn: 0,
      player: null,
      foe: setup.foeMon,
      moves: [],
      party: [],
      mustSwitch: false,
      log: [],
      events: [],
      result: null,
      waiting: false,
      balls: {},
      wild: true,
      safari: { balls: this.balls, menu: setup.texts.menu, player: setup.player }
    }
  }

  private fill(t: string): string {
    return t.replace(/\{PLAYER\}/g, this.setup.player).replace(/\{MON\}/g, this.setup.foeMon.name)
  }

  // phrase affichée avec un temps de lecture (événement du combat), comme les phrases de la ROM
  private say(text: string, event = true): void {
    const t = this.fill(text).replace(/\n/g, ' ')
    this.view.log.push(t)
    if (event) this.view.events.push({ seq: ++this.seq, fx: 'text', side: 1, text: t })
  }

  private emit(): void {
    this.onUpdate({ ...this.view, log: [...this.view.log], events: [...this.view.events], safari: { balls: this.balls, menu: this.setup.texts.menu, player: this.setup.player } })
  }

  getView(): BattleView {
    return this.view
  }

  start(notice = ''): void {
    const name = this.setup.foeMon.name
    this.view.log.push(msg().wild(name))
    this.view.events.push({ seq: ++this.seq, fx: 'enter', side: 1, mon: this.setup.foeMon, text: msg().wild(name) })
    if (notice) this.say(notice)
    this.emit()
  }

  private end(result: BattleResult, captured?: StoredMon): void {
    this.view.result = result
    this.view.waiting = false
    this.emit()
    this.onFinish(result, captured)
  }

  async act(kind: SafariAct): Promise<void> {
    if (this.view.result !== null || this.view.waiting) return
    if (kind === 'run') {
      this.say(msg().fled, false)
      return this.end('flee')
    }
    const refused = kind === 'ball' ? this.rule() : null
    if (refused) {
      // Nuzlocke : balle refusée, rien n'est consommé et le monstre ne joue pas
      this.say(refused)
      return this.emit()
    }
    this.view.waiting = true
    this.view.turn++
    const flees = fleeRoll(this.state, this.rng) // choisi avant l'action du joueur
    if (kind === 'ball') {
      if (this.balls <= 0) {
        this.view.waiting = false
        return
      }
      this.balls--
      await this.onBalls(this.balls)
      this.view.log.push(msg().throwBall(msg().ballNames.safariball))
      const m = this.setup.foeMon
      const res = attemptCatch({ hp: m.hp, maxHp: m.maxHp, catchRate: safariCatchRate(this.state.catchFactor), ball: 'safariball' }, this.rng)
      this.view.captureAnim = { id: ++this.animId, ball: 'safariball', shakes: res.shakes, caught: res.caught, failText: res.caught ? undefined : msg().catchFail(res.shakes) }
      if (res.caught) {
        this.view.log.push(msg().caught(m.name))
        const captured: StoredMon = { ...this.setup.foe, nickname: undefined, ball: 'safariball', originTrainer: this.setup.player, caughtAt: Date.now(), currentHp: m.maxHp }
        return this.end('caught', captured)
      }
      this.view.log.push(msg().catchFail(res.shakes))
      if (this.balls === 0) {
        // l'annonceur sonne la fin juste après la dernière balle (issue « plus de Safari Balls »)
        this.say(this.setup.texts.noBalls)
        return this.end('flee')
      }
    } else if (kind === 'bait') {
      throwBait(this.state, this.rng)
      this.say(this.setup.texts.bait)
    } else {
      throwRock(this.state, this.rng)
      this.say(this.setup.texts.rock)
    }
    if (flees) {
      this.say(msg().wildFled(this.setup.foeMon.name))
      noteWildFled() // Shiny Hunt : casse la chaîne de cette espèce
      return this.end('flee')
    }
    const w = watch(this.state, this.setup.catchRate)
    this.say(w === 'angry' ? this.setup.texts.angry : w === 'eating' ? this.setup.texts.eating : this.setup.texts.watch)
    this.view.waiting = false
    this.emit()
  }
}
