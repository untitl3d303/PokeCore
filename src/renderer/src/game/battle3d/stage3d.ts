// La scène 3D d'un combat du jeu : elle suit ce que l'écran montre (mêmes conditions que les images 2D, donc jamais
// de monstre invisible ou en double) et joue les séquences d'Ultra-Soleil. Placement et caméra : game3d/battle/field.
import { TYPE_COLOR, type BattleEvent } from '@shared/battle'
import { COMMON_EFFECTS } from '@shared/n3ds/effectCommands'
import { playEffect } from '../../game3d/effects'
import { lookKey } from '../../game3d/battle/assets'
import { Field } from '../../game3d/battle/field'
import { burst, flash } from '../../game3d/battle/fx'
import { boxOf } from '../../game3d/battle/places'
import { easeOut } from '../../game3d/battle/tween'
import { playBall, type BallRequest } from './ball3d'
import { lookOf, extraSequence, keyOf, moveOf, type Spot3d } from './spots'

/** attente la plus longue de la matière refaite avant une entrée */
const DRESS_MS = 2500

export interface ScreenRect {
  left: number
  right: number
  top: number
  bottom: number
}

export interface ScreenSpot {
  x: number
  y: number
  ground: number
}

export class Stage3d extends Field {
  private wanted: Record<string, Spot3d | undefined> = {}
  private loading = new Map<string, Promise<void>>()
  /** taille montrée de chaque place (0 = caché) */
  private sizes = new Map<string, number>()
  private turns = new Map<string, number>()
  private fainted = new Set<string>()
  private seenFx = new Map<string, number>()
  /** un modèle illisible : le combat repasse à l'affichage habituel */
  onFail: (why: string) => void = () => {}

  /** places occupées par un lancer de Ball : l'écran ne les change pas pendant ce temps */
  private held = new Set<string>()

  get effects(): Field['fx'] {
    return this.fx
  }
  get gone(): boolean {
    return this.dead
  }
  get layout(): 'singles' | 'doubles' {
    return this.mode
  }
  playing(effect: { cancel(): void }): void {
    this.effect = effect
  }

  /** un lancer de Ball prend la place. `onOut` : le {#Mon} envoyé sort de sa Ball (l'écran peut le montrer) */
  async ball(req: BallRequest, look: Spot3d['look'] | null, onOut: () => void = () => {}): Promise<void> {
    const key = keyOf(req.pos)
    let out = req.op !== 'send'
    const release = (): void => {
      this.held.delete(key)
      if (out) return
      out = true
      onOut()
    }
    this.held.add(key)
    try {
      if (req.op === 'send' && look) {
        this.wanted[key] = { look, visible: false, fx: null, fxKey: this.seenFx.get(key) ?? 0 }
        await this.settle(key)
        this.conceal(key)
        // sorti de sa Ball déjà refait : sinon il changerait d'aspect sous les yeux du joueur
        const mon = this.mon(key)
        if (mon) await this.engine.dressed(mon.assets, DRESS_MS)
      }
      await playBall(this, req, release)
    } finally {
      release()
    }
  }

  async sparkle(pos: number): Promise<void> {
    const effect = await this.fx.load(COMMON_EFFECTS.shinyStar)
    const key = keyOf(pos)
    if (effect && !this.dead && this.mon(key)) await playEffect(this.engine, effect, { attacker: key, defenders: [] }, { keep: true, camera: false }).done
  }

  conceal(key: string): void {
    this.turns.set(key, (this.turns.get(key) ?? 0) + 1)
    this.sizes.set(key, 0)
    this.size(key, 0)
  }

  /** remet le {#Mon} à sa taille entière (évasion de la Ball) */
  reveal(key: string): void {
    this.sizes.set(key, 1)
    this.turns.set(key, (this.turns.get(key) ?? 0) + 1)
    this.size(key, 1)
  }

  set doubles(on: boolean) {
    this.mode = on ? 'doubles' : 'singles'
  }

  /** met la scène dans l'état voulu ; la promesse se termine quand les modèles demandés sont posés */
  apply(spots: Record<string, Spot3d | undefined>): Promise<void> {
    for (const key of this.held) spots = { ...spots, [key]: this.wanted[key] }
    this.wanted = spots
    for (const key of this.bodies.keys()) if (!spots[key]) this.follow(key)
    return Promise.all(Object.keys(spots).map((key) => this.settle(key))).then(() => undefined)
  }

  private settle(key: string): Promise<void> {
    const spot = this.wanted[key]
    if (!spot) return Promise.resolve()
    if (this.bodies.get(key)?.look === lookKey(spot.look)) {
      this.react(key, spot)
      return Promise.resolve()
    }
    const running = this.loading.get(key)
    if (running) return running
    const look = spot.look
    const load = this.setModel(key, look as Parameters<Field['setModel']>[1]).then((ok) => {
      this.loading.delete(key)
      if (this.dead) return
      if (!ok) return this.onFail(`modèle ${look.species} illisible`)
      // un modèle tout juste posé reste caché jusqu'à ce que sa place le montre
      this.mon(key)!.visible = false
      this.sizes.set(key, 0)
      this.fainted.delete(key)
      return this.settle(key)
    })
    this.loading.set(key, load)
    return load
  }

  private react(key: string, spot: Spot3d): void {
    if (!spot.visible) this.fainted.delete(key)
    this.follow(key)
    if (spot.fxKey === this.seenFx.get(key)) return
    this.seenFx.set(key, spot.fxKey)
    if (spot.fx === 'hit') void this.hurt(key)
    else if (spot.fx === 'faint') this.fall(key)
  }

  private size(key: string, factor: number): void {
    const body = this.bodies.get(key)
    const mon = this.mon(key)
    if (!body || !mon) return
    mon.visible = factor > 0.02
    this.place(key, body.scale * Math.max(0.02, factor))
  }

  private follow(key: string): void {
    if (this.held.has(key)) return
    const spot = this.wanted[key]
    const target = spot?.visible && !this.fainted.has(key) ? (spot.scale ?? 1) : 0
    const now = this.sizes.get(key) ?? 0
    if (target === now) return
    this.sizes.set(key, target)
    const turn = (this.turns.get(key) ?? 0) + 1
    this.turns.set(key, turn)
    const step = (run: (t: number) => void) => (t: number): void => {
      if (this.turns.get(key) === turn) run(t)
    }
    // taille imposée (rappel, capture) : elle suit l'animation de la Ball
    if (spot?.scale !== undefined) return this.size(key, target)
    if (target > 0 && now === 0) {
      this.act(key, 'entry')
      void flash(this.layer, this.point(key), this.pixels(key) * 1.3, 450)
      const cry = spot?.entry?.cry
      cry?.()
      this.size(key, 0.05)
      void this.tweens.run(0.4, step((t) => this.size(key, 0.05 + (target - 0.05) * easeOut(t))))
    } else if (target === 0) {
      void this.tweens.run(0.22, step((t) => this.size(key, now * (1 - t))))
    } else this.size(key, target)
  }

  /** K.O. : le mouvement du modèle, puis il s'enfonce et disparaît (650 ms, la durée de l'effet 2D) */
  private fall(key: string): void {
    const body = this.bodies.get(key)
    if (!body || !this.mon(key)) return
    this.fainted.add(key)
    this.sizes.set(key, 0)
    const turn = (this.turns.get(key) ?? 0) + 1
    this.turns.set(key, turn)
    this.act(key, 'faint', true)
    void this.tweens.run(1, (t) => {
      if (this.turns.get(key) !== turn) return
      const drop = Math.max(0, (t - 0.55) / 0.45)
      this.place(key, body.scale * (1 - 0.6 * drop), [0, -body.size.height * drop, 0])
      if (t >= 1) this.mon(key)!.visible = false
    })
  }

  /** animation d'un événement du combat ; jamais bloquante plus de 20 s */
  event(ev: BattleEvent, extra?: { status?: boolean; heal?: boolean; animArg?: number; mega?: boolean }): Promise<void> {
    const run = extra?.mega ? this.mega(ev) : extra ? this.single(ev, extra) : this.move(moveOf(ev) as Parameters<Field['move']>[0]).done
    return Promise.race([run.catch((e) => console.warn('combat 3D', e)), new Promise<void>((r) => setTimeout(r, 20000))]).then(() => undefined)
  }

  /** Méga-Évolution : séquence d'Ultra-Soleil, le modèle de la forme Méga prend la place */
  private async mega(ev: BattleEvent): Promise<void> {
    const key = keyOf(ev.side + 2 * (ev.slot ?? 0))
    const look = ev.mon && lookOf(ev.mon)
    const now = this.wanted[key]
    if (!look || !now || !this.mon(key)) return
    // la place est tenue : sync() ne remet pas l'ancien modèle pendant la séquence
    this.held.add(key)
    this.wanted[key] = { ...now, look }
    try {
      await this.transform(key, look as Parameters<Field['transform']>[1], 'mega')
    } finally {
      this.held.delete(key)
    }
  }

  /** statut, stats, soin : la séquence de la ROM, sinon un éclat discret */
  private async single(ev: BattleEvent, extra: { status?: boolean; heal?: boolean; animArg?: number }): Promise<void> {
    const key = keyOf(ev.side + 2 * (ev.slot ?? 0))
    if (!this.mon(key)) return
    const number = extraSequence(ev, extra)
    const effect = number ? await this.fx.load(number) : null
    if (this.dead) return
    if (effect) {
      const playing = this.fx.play(this.engine, effect, key, [], { speed: 1 })
      this.effect = playing
      await playing.done
    } else await burst(this.layer, this.point(key), extra.animArg !== undefined ? (ev.up ? TYPE_COLOR.Fire : TYPE_COLOR.Water) : TYPE_COLOR.Psychic, this.pixels(key), 600)
  }

  /** centre et sol d'un combattant à l'écran, en pixels de la page */
  onScreen(pos: number): ScreenSpot | null {
    const key = keyOf(pos)
    const body = this.bodies.get(key)
    const centre = body && this.engine.anchor(key, 'center')
    if (!body || !centre) return null
    const box = this.engine.canvas.getBoundingClientRect()
    const feet = this.engine.project([body.position[0], Math.max(0, body.size.bottom), body.position[2]])
    return { x: centre.x + box.left, y: centre.y + box.top, ground: feet.y + box.top }
  }

  /** contour (rectangle) de chaque combattant montré, en pixels de la page */
  rects(): ScreenRect[] {
    const box = this.engine.canvas.getBoundingClientRect()
    return [...this.bodies].flatMap(([key, body]) => {
      if (!this.mon(key)?.visible) return []
      const { min, max } = boxOf(body.position, body.size)
      const seen = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.engine.project([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]))
      const xs = seen.map((p) => p.x + box.left)
      const ys = seen.map((p) => p.y + box.top)
      return [{ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }]
    })
  }

  /** combattants chargés (essais) */
  get loaded(): string[] {
    return [...this.bodies.keys()]
  }
}
