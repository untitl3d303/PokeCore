// Combat du Parc de l'Amitié : pas de monstre du joueur, Parc Ball ou fuite ; la Parc Ball prend à coup sûr (supposé).
import { tr } from '@shared/lang/tr'
import type { BattleMon, BattleResult, BattleView, SafariAct } from '@shared/battle'
import { msg } from './gameLang'

export class SinnohParkBattle {
  private view: BattleView
  private animId = 0
  private seq = 0

  constructor(
    private foe: BattleMon,
    private balls: number,
    private player: string,
    private onUpdate: (v: BattleView) => void,
    private onCaught: () => Promise<void>
  ) {
    this.view = { turn: 0, player: null, foe, moves: [], party: [], mustSwitch: false, log: [], events: [], result: null, waiting: false, balls: {}, wild: true, safari: this.safari() }
  }

  private safari(): NonNullable<BattleView['safari']> {
    return { balls: this.balls, menu: [tr('PARC BALL', 'PARK BALL'), tr('FUITE', 'RUN')], acts: ['ball', 'run'], player: this.player }
  }

  private emit(): void {
    this.onUpdate({ ...this.view, log: [...this.view.log], events: [...this.view.events], safari: this.safari() })
  }

  getView(): BattleView {
    return this.view
  }

  start(): void {
    const text = msg().wild(this.foe.name)
    this.view.log.push(text)
    this.view.events.push({ seq: ++this.seq, fx: 'enter', side: 1, mon: this.foe, text })
    this.emit()
  }

  private end(result: BattleResult): void {
    this.view.result = result
    this.view.waiting = false
    this.emit()
  }

  async act(kind: SafariAct): Promise<void> {
    if (this.view.result !== null || this.view.waiting) return
    if (kind === 'run') {
      this.view.log.push(msg().fled)
      return this.end('flee')
    }
    if (kind !== 'ball' || this.balls <= 0) return
    this.view.waiting = true
    this.view.turn++
    await this.onCaught() // la prise est notée avant d'être montrée : fermer le jeu ici ne perd rien
    this.balls--
    const text = msg().throwBall(tr('Parc Ball', 'Park Ball'))
    this.view.log.push(text)
    this.view.captureAnim = { id: ++this.animId, ball: 'safariball', shakes: 3, caught: true, text }
    this.view.log.push(msg().caught(this.foe.name))
    this.end('caught')
  }
}
