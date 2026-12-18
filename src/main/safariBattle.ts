// Combat du Parc Safari : le joueur n'envoie pas de monstre ; il lance une Safari Ball, un APPÂT ou une PIERRE, ou fuit.
// Règles de la ROM : src/shared/safari.ts. Le monstre sauvage décide de fuir avant l'action du joueur (IA 0x80C942C).
import { noteWildFled } from './shinyHunt'
import { msg } from './gameLang'
import { tr } from '@shared/lang/tr'
import { blockLevel } from '@shared/pokeblock'
import { attemptCatch, type Rng } from '@shared/catch'
import type { BattleMon, BattleResult, BattleView, SafariAct } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { fleeRoll, safariCatchRate, startFactors, throwBait, throwRock, watch, type SafariState } from '@shared/safari'
import type { SafariEmData, SafariTexts } from '@shared/safariData'
import { EM_SAFARI_ACTS, feelOf, fleeRollEm, goNear, startEm, throwBlock, type Feel, type Pokeblock, type SafariEmState } from '@shared/safariEm'

export interface SafariSetup {
  foe: StoredMon
  foeMon: BattleMon // nom français, niveau, PV pleins, n° de dex
  catchRate: number
  fleeRate: number
  balls: number
  player: string // nom du joueur ({PLAYER})
  texts: SafariTexts
  em?: { data: SafariEmData; nature: number; blocks: Pokeblock[]; colors?: string[] } // Hoenn : BALL / bloc / APPROCHER / FUITE, nature du monstre, blocs du Coffret
}

export class SafariBattle {
  private view: BattleView
  private state: SafariState
  private emState: SafariEmState | null
  private blocks: Pokeblock[]
  private seq = 0
  private animId = 0
  private balls: number
  rng: Rng = Math.random
  rule: () => string | null = () => null // Nuzlocke : raison d'interdire la Safari Ball (null = permis)

  constructor(
    private setup: SafariSetup,
    private onUpdate: (v: BattleView) => void,
    private onBalls: (balls: number) => Promise<void>, // balle lancée : nouveau compte, écrit dans la sauvegarde
    private onFinish: (result: BattleResult, captured?: StoredMon) => void,
    private onBlock: (index: number) => Promise<void> = async () => {} // bloc lancé : retiré du Coffret
  ) {
    this.balls = setup.balls
    this.state = startFactors(setup.catchRate, setup.fleeRate)
    this.emState = setup.em ? startEm(setup.catchRate) : null
    this.blocks = [...(setup.em?.blocks ?? [])]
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
      safari: this.safariView()
    }
  }

  private safariView(): NonNullable<BattleView['safari']> {
    const em = this.setup.em?.data
    return em ? { balls: this.balls, menu: em.menu, player: this.setup.player, acts: EM_SAFARI_ACTS, blocks: this.blocks.length, blockLabels: this.blocks.map((b) => `${this.setup.em?.colors?.[b.color - 1] ?? ''} ${tr('Niv.', 'Lv.')} ${blockLevel(b)}`.trim()) } : { balls: this.balls, menu: this.setup.texts.menu, player: this.setup.player }
  }

  private fill(t: string): string {
    return t.replace(/\{PLAYER\}/g, this.setup.player).replace(/\{MON\}/g, this.setup.foeMon.name).replace(/\{BLOCK\}/g, this.setup.em?.data.menu[1] ?? '')
  }

  // phrase affichée avec un temps de lecture (événement du combat), comme les phrases de la ROM
  private say(text: string, event = true): void {
    const t = this.fill(text).replace(/\n/g, ' ')
    this.view.log.push(t)
    if (event) this.view.events.push({ seq: ++this.seq, fx: 'text', side: 1, text: t })
  }

  private emit(): void {
    this.onUpdate({ ...this.view, log: [...this.view.log], events: [...this.view.events], safari: this.safariView() })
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

  async act(kind: SafariAct, slot = 0): Promise<void> {
    if (this.view.result !== null || this.view.waiting) return
    if (kind === 'run') {
      this.say(msg().fled, false)
      return this.end('flee')
    }
    if ((kind === 'block' || kind === 'near') && !this.emState) return
    if (kind === 'block' && !this.blocks[slot]) return // Coffret vide : l écran du Coffret ne donne que « annuler »
    if ((kind === 'bait' || kind === 'rock') && this.emState) return
    const refused = kind === 'ball' ? this.rule() : null
    if (refused) {
      // Nuzlocke : balle refusée, rien n'est consommé et le monstre ne joue pas
      this.say(refused)
      return this.emit()
    }
    this.view.waiting = true
    this.view.turn++
    const flees = this.emState ? fleeRollEm(this.emState, this.rng) : fleeRoll(this.state, this.rng) // choisi avant l'action du joueur
    if (kind === 'ball') {
      if (this.balls <= 0) {
        this.view.waiting = false
        return
      }
      this.balls--
      await this.onBalls(this.balls)
      this.view.log.push(msg().throwBall(msg().ballNames.safariball))
      const m = this.setup.foeMon
      const res = attemptCatch({ hp: m.hp, maxHp: m.maxHp, catchRate: safariCatchRate((this.emState ?? this.state).catchFactor), ball: 'safariball' }, this.rng)
      this.view.captureAnim = { id: ++this.animId, ball: 'safariball', shakes: res.shakes, caught: res.caught, failText: res.caught ? undefined : msg().catchFail(res.shakes) }
      if (res.caught) {
        this.view.log.push(msg().caught(m.name))
        const captured: StoredMon = { ...this.setup.foe, nickname: undefined, ball: 'safariball', originTrainer: this.setup.player, caughtAt: Date.now(), currentHp: m.maxHp }
        return this.end('caught', captured)
      }
      this.view.log.push(msg().catchFail(res.shakes))
      if (this.balls === 0) {
        // l'annonceur sonne la fin juste après la dernière balle (issue « plus de Safari Balls »)
        this.say(this.setup.em?.data.texts.noBalls ?? this.setup.texts.noBalls)
        return this.end('flee')
      }
    } else if (kind === 'near' && this.emState) {
      this.say(goNear(this.emState) === 'closer' ? this.setup.em!.data.texts.closer : this.setup.em!.data.texts.cantCloser)
    } else if (kind === 'block' && this.emState) {
      const em = this.setup.em!
      const block = this.blocks.splice(slot, 1)[0]
      await this.onBlock(slot)
      const feel = feelOf(em.nature, block) as Feel
      throwBlock(this.emState, feel)
      this.say(em.data.texts.threw)
      this.say([em.data.texts.curious, em.data.texts.enthralled, em.data.texts.ignored][feel])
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
    if (this.emState) {
      this.say(this.setup.em!.data.texts.watch)
      this.view.waiting = false
      return this.emit()
    }
    const w = watch(this.state, this.setup.catchRate)
    this.say(w === 'angry' ? this.setup.texts.angry : w === 'eating' ? this.setup.texts.eating : this.setup.texts.watch)
    this.view.waiting = false
    this.emit()
  }
}
