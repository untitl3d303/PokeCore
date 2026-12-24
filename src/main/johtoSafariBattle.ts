// Combat du Parc Safari de HeartGold : BALL / APPÂT / BOUE / FUITE, sans monstre du joueur.
import { johtoBait, johtoFlees, johtoMud, johtoThrow, newFactors } from '@shared/johtoSafari'
import { tr } from '@shared/lang/tr'
import type { Rng } from '@shared/catch'
import type { BattleMon, BattleResult, BattleView, SafariAct } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { msg } from './gameLang'
import { noteWildFled } from './shinyHunt'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { engineText } from './nds/gen4/gen4ScriptText'
import { readGen4Text } from './nds/gen4/gen4Text'
import type { NdsRom } from './nds/ndsRom'

export interface JohtoBattleTexts {
  watching: string
  noBalls: string
  throwsBait: string
  eating: string
  busy: string
  mud: string
  angry: string
  furious: string
}

export function johtoBattleTexts(rom: NdsRom): JohtoBattleTexts {
  const t = readGen4Text(rom.narc('msgdata/pl_msg.narc')[197])
  const [watching, noBalls, throwsBait, eating, busy, mud, angry, furious] = t.slice(849, 857)
  return { watching, noBalls, throwsBait, eating, busy, mud, angry, furious }
}

export interface JohtoBattleSetup {
  foe: StoredMon
  foeMon: BattleMon
  catchRate: number
  fleeRate: number
  balls: number
  player: string
  texts: JohtoBattleTexts
}

export class JohtoSafariBattle {
  private view: BattleView
  private factors = newFactors()
  private balls: number
  private seq = 0
  private animId = 0
  rng: Rng = Math.random
  rule: () => string | null = () => null // Nuzlocke : raison d'interdire la Ball

  constructor(
    private setup: JohtoBattleSetup,
    private onUpdate: (v: BattleView) => void,
    private onBalls: (balls: number) => Promise<void>,
    private onFinish: (result: BattleResult, captured?: StoredMon) => void
  ) {
    this.balls = setup.balls
    this.view = { turn: 0, player: null, foe: setup.foeMon, moves: [], party: [], mustSwitch: false, log: [], events: [], result: null, waiting: false, balls: {}, wild: true, safari: this.safariView() }
  }

  private safariView(): NonNullable<BattleView['safari']> {
    return { balls: this.balls, menu: [tr('{#Ball}', '{#Ball}'), tr('APPÂT', 'BAIT'), tr('BOUE', 'MUD'), tr('FUITE', 'RUN')], player: this.setup.player }
  }

  // phrase de la ROM, ses noms posés, avec un temps de lecture
  private say(raw: string): void {
    const text = engineText(raw.replace(/\{103[^}]*\}/g, this.setup.player).replace(/\{100[^}]*\}/g, this.setup.foeMon.name)).replace(/\s+/g, ' ').trim()
    this.view.log.push(text)
    this.view.events.push({ seq: ++this.seq, fx: 'text', side: 1, text })
  }

  private emit(): void {
    this.onUpdate({ ...this.view, log: [...this.view.log], events: [...this.view.events], safari: this.safariView() })
  }

  getView(): BattleView {
    return this.view
  }

  start(notice = ''): void {
    const text = msg().wild(this.setup.foeMon.name)
    this.view.log.push(text)
    this.view.events.push({ seq: ++this.seq, fx: 'enter', side: 1, mon: this.setup.foeMon, text })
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
      this.view.log.push(msg().fled)
      return this.end('flee')
    }
    if (kind !== 'ball' && kind !== 'bait' && kind !== 'rock') return
    const refused = kind === 'ball' ? this.rule() : null
    if (refused) {
      this.say(refused)
      return this.emit()
    }
    if (kind === 'ball' && this.balls <= 0) return
    this.view.waiting = true
    this.view.turn++
    const { texts, foeMon } = this.setup
    const flees = johtoFlees(this.setup.fleeRate, this.factors, this.rng) // choisi avant l'action du joueur
    if (kind === 'ball') {
      await this.onBalls(--this.balls)
      this.view.log.push(msg().throwBall(msg().ballNames.safariball))
      const res = johtoThrow(this.setup.catchRate, this.factors, this.rng)
      this.view.captureAnim = { id: ++this.animId, ball: 'safariball', shakes: res.shakes, caught: res.caught, failText: res.caught ? undefined : msg().catchFail(res.shakes) }
      if (res.caught) {
        this.view.log.push(msg().caught(foeMon.name))
        return this.end('caught', { ...this.setup.foe, nickname: undefined, ball: 'safariball', originTrainer: this.setup.player, caughtAt: Date.now(), currentHp: foeMon.maxHp })
      }
      this.view.log.push(msg().catchFail(res.shakes))
      if (this.balls === 0) {
        this.say(texts.noBalls)
        return this.end('flee')
      }
    } else if (kind === 'bait') {
      this.say(texts.throwsBait)
      this.say(johtoBait(this.factors, this.rng) ? texts.eating : texts.busy)
    } else {
      this.say(texts.mud)
      this.say(johtoMud(this.factors, this.rng) ? texts.angry : texts.furious)
    }
    if (flees) {
      this.say(msg().wildFled(foeMon.name))
      noteWildFled()
      return this.end('flee')
    }
    if (kind === 'ball') this.say(texts.watching)
    this.view.waiting = false
    this.emit()
  }
}

export interface JohtoStart {
  foe: StoredMon
  name: string // nom affiché
  catchRate: number
  fleeRate: number
  rule: () => string | null
  notice: string
  update: (v: BattleView) => void
  finish: (result: BattleResult, captured?: StoredMon) => Promise<void>
}

/** Lance le combat du Parc avec les Balls de la partie ; les prises sont notées pour les défis de Baoba. */
export async function startJohtoSafari(o: JohtoStart): Promise<JohtoSafariBattle | null> {
  const save = await loadSave()
  const rom = await platinumRom()
  if (!rom || save.johtoSafari?.balls === undefined) return null
  const { foe } = o
  const maxHp = computeStats(foe)?.hp ?? foe.currentHp
  const foeMon: BattleMon = { name: o.name, level: foe.level, hp: maxHp, maxHp, dexNum: gameDex.species.get(foe.species).num, shiny: foe.shiny, gender: foe.gender === 'M' || foe.gender === 'F' ? foe.gender : undefined }
  const battle = new JohtoSafariBattle(
    { foe, foeMon, catchRate: o.catchRate, fleeRate: o.fleeRate, balls: save.johtoSafari.balls, player: save.trainerName, texts: johtoBattleTexts(rom) },
    o.update,
    async (balls) => {
      const s = await loadSave()
      if (s.johtoSafari) s.johtoSafari.balls = balls
      await writeSave(s)
    },
    (result, captured) =>
      void o.finish(result, captured).then(async () => {
        if (!captured) return
        const s = await loadSave()
        if (s.johtoSafari) (s.johtoSafari.caught ??= []).push(captured.uid)
        await writeSave(s)
      })
  )
  battle.rule = o.rule
  battle.start(o.notice)
  return battle
}
