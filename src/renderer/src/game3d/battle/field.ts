// La scène du combat : les modèles à leur place, leurs mouvements, la caméra qui cadre les deux camps.
import type { Mon7 } from '@shared/battle7Types'
import { motionFor, type Action } from '../../../../shared/n3ds/motionSlots'
import type { Scene3DEngine } from '../engine'
import type { Mon } from '../mon'
import type { ScreenPoint, Vec3 } from '../types'
import type { Models } from './assets'
import { lookKey } from './assets'
import { fitCamera, hullOf, sizeScale, type View } from './camera'
import { clearView, type Angle } from './clearView'
import { CoverWatch } from './covers'
import { cloudOf, placed } from './silhouette'
import type { Playing, Presenter } from './director'
import type { RomFx } from './romFx'
import { fallbackAttack, type FallbackStage } from './fallback'
import { burst, clearFx, flash } from './fx'
import { baseView, boxOf, home, type Size } from './places'
import { sound } from './sound'
import { easeOut, Tweens } from './tween'
import type { FieldView } from './view'

export interface Body {
  look: string
  cry?: [number, number]
  /** échelle montrée et taille à cette échelle */
  scale: number
  size: Size
  position: Vec3
  yaw: number
  /** sommets posés à sa place : ce qu'il cache à l'écran */
  cloud: Vec3[]
}

export interface FieldHooks {
  message(text: string): void
  show(view: FieldView): void
}

type Move = Parameters<Presenter['move']>[0]

export class Field implements Presenter {
  protected bodies = new Map<string, Body>()
  protected tweens = new Tweens()
  private goal: View = { target: [0, 80, 0], distance: 800 }
  private now: View = { target: [0, 80, 0], distance: 800 }
  /** angle voulu (celui qui dégage les adversaires) et angle montré, qui le rejoint en douceur */
  private angle: Angle | null = null
  private turned: Angle | null = null
  private angles = new Map<string, Angle>()
  private clock = 0
  private aspect = 0
  private watch = new CoverWatch()
  private placed = false
  protected mode: 'singles' | 'doubles'
  protected dead = false
  private generation = 0
  protected effect: { cancel(): void } | null = null
  /** augmente à chaque passage rapide : un effet encore en lecture n'est plus joué */
  private cuts = 0
  /** le joueur choisit : la caméra bouge un peu, comme dans le jeu */
  choosing = false

  constructor(
    readonly engine: Scene3DEngine,
    protected readonly layer: HTMLElement,
    private readonly models: Models,
    protected readonly fx: RomFx,
    mode: 'singles' | 'doubles',
    private readonly hooks: FieldHooks
  ) {
    this.mode = mode
    engine.onFrame = (seconds) => this.frame(seconds)
  }

  set speed(value: number) {
    this.tweens.speed = value
    this.speedValue = value
  }
  private speedValue = 1

  private frame(seconds: number): void {
    this.clock += seconds
    this.tweens.update(seconds)
    const aspect = (this.engine.canvas.clientWidth || 16) / (this.engine.canvas.clientHeight || 9)
    const resized = Math.abs(aspect - this.aspect) > 0.01
    if (resized) this.aspect = aspect
    // l'interface change (commandes montrées ou cachées, barres) : recadrer autour
    if (this.watch.changed(this.clock, resized, this.layer.parentElement) || resized) this.reframe()
    // un effet en cours reprend la caméra après ce réglage (playEffect)
    const k = 1 - Math.exp(-seconds * 3)
    this.now.distance += (this.goal.distance - this.now.distance) * k
    this.now.target = this.now.target.map((v, i) => v + (this.goal.target[i] - v) * k) as Vec3
    const base = baseView(this.mode)
    const to = this.angle ?? base
    const at = this.turned ?? to
    this.turned = { yaw: at.yaw + (to.yaw - at.yaw) * k, pitch: at.pitch + (to.pitch - at.pitch) * k }
    const sway = this.choosing ? Math.sin(this.clock * 0.45) * 0.07 : 0
    this.engine.camera = { yaw: this.turned.yaw + sway, pitch: this.turned.pitch, fov: base.fov, distance: this.now.distance, target: this.now.target }
  }

  private reframe(): void {
    const side = (near: boolean): Vec3[][] => [...this.bodies].filter(([key]) => key.startsWith('p1') === near).map(([, b]) => b.cloud)
    // combat du jeu en plein écran : rien ne doit toucher l'interface, la boîte est celle des sommets eux-mêmes
    const exact = Boolean(this.layer.parentElement?.querySelector('[data-plein]'))
    const boxes = [...this.bodies.values()].map((b) => (exact ? hullOf(b.cloud) : boxOf(b.position, b.size)))
    if (!boxes.length) return
    const base = baseView(this.mode)
    const wide = this.mode === 'doubles'
    const aspect = this.aspect || 16 / 9
    const inside = { left: -0.9, right: 0.9, bottom: -0.88, top: 0.86 }
    const min = wide ? 900 : 640
    const fit = (at: Angle): View => fitCamera(boxes, at.yaw, at.pitch, base.fov, aspect, inside, min, this.watch.covers)
    // la recherche coûte jusqu'à un dixième de seconde : une fois par combinaison de combattants et d'interface
    const state = JSON.stringify([exact, [...this.bodies].map(([key, b]) => [key, b.look]), aspect.toFixed(2), this.watch.covers.map((c) => [c.left, c.top].map((v) => v.toFixed(1)))])
    this.angle = this.angles.get(state) ?? clearView(side(true), side(false), base, this.angle, base.fov, aspect, fit)
    this.angles.set(state, this.angle)
    this.goal = fit(this.angle)
    if (!this.placed) {
      this.placed = true
      this.now = { target: [...this.goal.target], distance: this.goal.distance }
      this.turned = this.angle
    }
  }

  protected mon(key: string): Mon | undefined {
    return this.engine.mon(key)
  }

  protected place(key: string, scale?: number, offset: Vec3 = [0, 0, 0]): void {
    const body = this.bodies.get(key)
    if (!body) return
    this.mon(key)?.setPlacement({ position: body.position.map((v, i) => v + offset[i]) as Vec3, yaw: body.yaw, scale: scale ?? body.scale })
  }

  /** charge et pose le modèle d'un combattant ; faux si illisible ou si la scène a changé entre-temps */
  protected async setModel(key: string, mon: Mon7): Promise<boolean> {
    const look = lookKey(mon)
    const known = this.bodies.get(key)
    if (known?.look === look && this.mon(key)) return true
    const generation = this.generation
    const assets = await this.models.load(mon)
    if (!assets || this.dead || generation !== this.generation) return false
    const added = this.engine.addMon(key, assets)
    const scale = sizeScale(Math.max(added.bounds.height, added.bounds.radius * 1.3))
    const size: Size = { radius: added.bounds.radius * scale, height: added.bounds.height * scale, bottom: added.bounds.bottom * scale }
    const at = home(this.mode, key, size)
    const cloud = placed(cloudOf(assets.model, assets.motions), at.position, at.yaw, scale)
    this.bodies.set(key, { look, cry: (assets as { cry?: [number, number] }).cry, scale, size, cloud, ...at })
    this.place(key)
    this.angle = null
    this.reframe()
    return true
  }

  private remove(key: string): void {
    this.engine.removeMon(key)
    this.bodies.delete(key)
  }

  /** ce que le repli d'attaque utilise de la scène */
  private get stage(): FallbackStage {
    return {
      layer: this.layer,
      tweens: this.tweens,
      speed: this.speedValue,
      act: (key, action) => this.act(key, action),
      point: (key) => this.point(key),
      pixels: (key) => this.pixels(key),
      shift: (key, offset) => this.place(key, undefined, offset),
      positionOf: (key) => this.bodies.get(key)?.position ?? null
    }
  }

  protected act(key: string, action: Action, hold = false): number {
    const mon = this.mon(key)
    if (!mon) return 0
    const motion = motionFor(mon.assets.motions, action)
    if (!motion) return 0
    mon.play(mon.assets.motions.indexOf(motion), hold ? { loop: false, speed: this.speedValue } : { loop: false, then: 0, speed: this.speedValue })
    return motion.frames / 30
  }

  protected point(key: string): ScreenPoint {
    return this.engine.anchor(key, 'center') ?? { x: this.layer.clientWidth / 2, y: this.layer.clientHeight / 2, visible: false, world: [0, 0, 0] }
  }

  /** taille à l'écran d'un combattant, en pixels */
  protected pixels(key: string): number {
    const body = this.bodies.get(key)
    if (!body) return 160
    const feet = this.engine.project([body.position[0], body.size.bottom, body.position[2]])
    const head = this.engine.project([body.position[0], body.size.bottom + body.size.height, body.position[2]])
    return Math.max(90, Math.min(520, Math.abs(feet.y - head.y)))
  }

  message(text: string): void {
    this.hooks.message(text)
  }

  show(view: FieldView): void {
    this.hooks.show(view)
  }

  sync(view: FieldView): void {
    this.generation++
    for (const key of [...this.bodies.keys()]) if (!view.spots[key]) this.remove(key)
    for (const [key, spot] of Object.entries(view.spots)) {
      if (!spot) continue
      void this.setModel(key, spot.mon).then((ok) => {
        const mon = ok ? this.mon(key) : undefined
        if (!mon) return
        this.place(key)
        mon.visible = !spot.fainted
        mon.play(0, { fade: 0 })
      })
    }
  }

  async enter(key: string, mon: Mon7): Promise<void> {
    if (!(await this.setModel(key, mon))) return
    const added = this.mon(key)!
    added.visible = true
    added.play(0, { fade: 0 })
    const scale = this.bodies.get(key)!.scale
    this.place(key, scale * 0.05)
    const length = this.act(key, 'entry')
    sound.cry(this.bodies.get(key)!.cry)
    void flash(this.layer, this.point(key), this.pixels(key) * 1.4, 500 / this.speedValue)
    await this.tweens.run(0.5, (t) => this.place(key, scale * (0.05 + 0.95 * easeOut(t))))
    await this.tweens.run(Math.min(0.5, length), () => {})
  }

  async leave(key: string): Promise<void> {
    const body = this.bodies.get(key)
    if (!body) return
    void flash(this.layer, this.point(key), this.pixels(key), 400 / this.speedValue)
    await this.tweens.run(0.3, (t) => this.place(key, body.scale * (1 - 0.98 * t)))
    this.remove(key)
  }

  move(event: Move): Playing {
    const key = `${event.who.side}:${event.who.pos}`
    const targets = event.targets.map((t) => `${t.side}:${t.pos}`).filter((t) => t !== key && this.bodies.has(t))
    let hit!: () => void
    const impact = new Promise<void>((r) => (hit = r))
    const cuts = this.cuts
    const done = (async () => {
      const effect = event.move.num > 0 ? await this.fx.load(event.move.num) : null
      if (this.dead || cuts !== this.cuts) return
      if (!effect || !this.mon(key)) {
        const played = fallbackAttack(this.stage, event, key, targets)
        void played.impact.then(hit)
        return played.done
      }
      const playing = this.fx.play(this.engine, effect, key, targets, { speed: this.speedValue, onImpact: hit })
      this.effect = playing
      await playing.done
    })().finally(hit)
    return { impact, done }
  }

  async hurt(key: string): Promise<void> {
    if (this.mon(key)?.animator.slot !== 16) this.act(key, 'damage')
    const mon = this.mon(key)
    if (!mon) return
    await this.tweens.run(0.45, (t) => {
      mon.blink = t < 1 && Math.floor(t * 8) % 2 === 1
    })
  }

  async faint(key: string): Promise<void> {
    const body = this.bodies.get(key)
    const mon = this.mon(key)
    if (!body || !mon) return
    const length = this.act(key, 'faint', true)
    sound.cry(body.cry)
    await this.tweens.run(Math.min(1.4, length || 0.3), () => {})
    await this.tweens.run(0.45, (t) => this.place(key, body.scale * (1 - 0.6 * t), [0, -body.size.height * t, 0]))
    mon.visible = false
  }

  async transform(key: string, mon: Mon7, kind: 'mega' | 'primal' | 'ultra' | 'forme'): Promise<void> {
    const assets = await this.models.load(mon)
    if (!assets || this.dead) return
    let swapped: Promise<boolean> | null = null
    const swap = (): void => {
      swapped ??= this.setModel(key, mon)
    }
    const number = kind === 'mega' ? await window.api.battle7.megaEffect(mon.species) : null
    const effect = number ? await this.fx.load(number) : null
    const cuts = this.cuts
    if (effect && this.mon(key)) {
      const playing = this.fx.play(this.engine, effect, key, [], { speed: this.speedValue, onForm: swap })
      this.effect = playing
      await playing.done
    } else await flash(this.layer, this.point(key), this.pixels(key) * 2.2, 1100 / this.speedValue, swap)
    if (cuts !== this.cuts) return
    swap()
    if (await swapped!) this.act(key, 'entry')
    sound.cry(this.bodies.get(key)?.cry)
    await this.tweens.run(0.7, () => {})
  }

  async zpower(key: string): Promise<void> {
    this.act(key, 'entry')
    await burst(this.layer, this.point(key), '#ffd23f', this.pixels(key) * 1.8, 900 / this.speedValue)
  }

  cancel(): void {
    this.cuts++
    this.effect?.cancel()
    this.effect = null
    this.tweens.finish()
    clearFx(this.layer)
  }

  dispose(): void {
    this.dead = true
    this.cancel()
    this.engine.onFrame = null
  }
}
