// Arène d'Ébènelle à l'écran : les trois plateformes sur la lave, le joueur emporté, les pivots et les butées.
// Vitesses de la console : une case en 2 tours (8 pixels par tour), un quart de tour en 16 tours.
import type Phaser from 'phaser'
import { denAction, denCollision, denEscapes, denPlats, denStore, DEN_SE, QUARTER, denArrive, type DenAction, type DenData, type DenPlat } from '@shared/johtoDen'
import { audio } from '../audio'

const TILE = 16
const TURN_MS = 1000 / 30
const TILE_MS = 2 * TURN_MS
const QUARTER_MS = 16 * TURN_MS
const DEPTH = 0.00005 // sur la lave (et ses images animées), sous les personnages

interface Story { vars: Record<number, number> }

export interface DenHooks {
  den: DenData
  collision: number[] // celle de la scène, réécrite
  state: () => Story | null
  save: (s: Story) => void
  player: () => Phaser.GameObjects.Sprite
  follower: () => Phaser.GameObjects.Sprite | null | undefined
  tile: () => { x: number; y: number }
  put: (x: number, y: number) => void
  hold: (on: boolean) => void
  lift: (x: number, y: number) => number
}

export class JohtoDenScene {
  private readonly ground: number[]
  private plats: DenPlat[]
  private images: Phaser.GameObjects.Image[] = []
  private gone = false

  constructor(private scene: Phaser.Scene, private h: DenHooks) {
    this.ground = h.collision.slice()
    const vars = h.state()?.vars ?? {}
    this.plats = denPlats(h.den, vars)
    const { x, y } = h.tile()
    // partie reprise sur la lave ou sans retour possible : à l'entrée, plateformes à leur place
    if (!denEscapes(h.den, this.ground, this.plats, x, y)) {
      const s = h.state()
      if (s && denArrive(s.vars)) h.save(s)
      this.plats = h.den.start
      h.put(...h.den.exits[0])
    }
    this.close()
    void this.dress()
    // le monstre suiveur reste rangé dans cette arène (le gardien l'arrête à l'entrée)
    const hide = (): void => void h.follower()?.setVisible(false)
    const end = (): void => {
      this.gone = true
      scene.events.off('postupdate', hide)
    }
    scene.events.on('postupdate', hide)
    scene.events.once('shutdown', end)
    scene.events.once('destroy', end)
  }

  private close(): void {
    denCollision(this.h.den, this.ground, this.plats).forEach((v, i) => (this.h.collision[i] = v))
  }

  private async dress(): Promise<void> {
    const keys = await Promise.all((this.h.den.pieces ?? []).map((turns, m) => Promise.all(turns.map(async (p, r) => {
      const img = new Image()
      img.src = `data:image/png;base64,${p.pngBase64}`
      await img.decode()
      const key = `den-${m}-${r}`
      if (!this.gone && !this.scene.textures.exists(key)) this.scene.textures.addImage(key, img)
      return key
    }))))
    if (this.gone || !keys.length) return
    this.images = this.plats.map((_, n) => this.scene.add.image(0, 0, keys[this.h.den.models[n]][0]).setDepth(DEPTH))
    this.plats.forEach((p, n) => this.place(n, p))
  }

  private place(n: number, p: DenPlat, dx = 0, dy = 0, angle = 0): void {
    const m = this.h.den.models[n]
    const art = this.h.den.pieces?.[m]?.[p.rot]
    if (!art) return
    this.images[n]?.setTexture(`den-${m}-${p.rot}`).setOrigin(art.ax / art.w, art.ay / art.h).setAngle(angle)
      .setPosition(p.x * TILE + TILE / 2 + dx, p.y * TILE + TILE / 2 - this.h.lift(p.x, p.y) + dy)
  }

  /** Le joueur vient de poser le pied sur (x, y) : true = un interrupteur, la main est prise. */
  stepped(x: number, y: number): boolean {
    const a = denAction(this.h.den, this.plats, x, y)
    if (!a) return false
    this.h.hold(true)
    void this.run(a).finally(() => {
      if (!this.gone) this.h.hold(false)
    })
    return true
  }

  private during(ms: number, step: (k: number) => void): Promise<void> {
    return new Promise((done) => {
      let t = 0
      const tick = (_time: number, delta: number): void => {
        t += delta
        const k = ms > 0 ? Math.min(1, t / ms) : 1
        step(k)
        if (k < 1) return
        this.scene.events.off('update', tick)
        done()
      }
      this.scene.events.on('update', tick)
    })
  }

  private async run(a: DenAction): Promise<void> {
    const p = this.plats[a.plat]
    const hero = this.h.player()
    const from = { x: hero.x, y: hero.y, depth: hero.depth }
    let moving = true
    const hum = (): void => void audio.playSe(DEN_SE.move).then((seconds) => {
      if (moving && !this.gone && seconds > 0) setTimeout(() => moving && !this.gone && hum(), Math.max(200, seconds * 1000))
    })
    hum()
    if (a.kind === 'slide') {
      const go = (k: number): void => {
        const [dx, dy] = [a.vec[0] * k * TILE, a.vec[1] * k * TILE]
        this.place(a.plat, p, dx, dy)
        hero.setPosition(from.x + dx, from.y + dy).setDepth(from.depth + dy / 1000)
      }
      await this.during(a.tiles * TILE_MS, (k) => go(k * a.tiles))
      if (a.bumped) {
        void audio.playSe(DEN_SE.bump)
        await this.during(a.tiles * TILE_MS, (k) => go((1 - k) * a.tiles))
      }
    } else if (a.angle) {
      const turn = (90 * a.angle) / QUARTER
      const ms = (QUARTER_MS * a.angle) / QUARTER
      if (a.bumped) void audio.playSe(DEN_SE.bump)
      await this.during(ms, (k) => this.place(a.plat, p, 0, 0, turn * k))
      if (a.bumped) await this.during(ms, (k) => this.place(a.plat, p, 0, 0, turn * (1 - k)))
    }
    moving = false
    audio.stopSe()
    if (this.gone) return
    this.plats = this.plats.map((old, n) => (n === a.plat ? a.next : old))
    this.place(a.plat, a.next)
    this.close()
    const s = this.h.state()
    if (s) {
      denStore(s.vars, this.plats)
      this.h.save(s)
    }
    this.h.put(...a.player)
  }
}
