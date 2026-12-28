// Ambiances de Platine à l'écran (main/nds/gen4/gen4Ambience). Comme sur DS : le brouillard touche le décor mais pas les
// personnages (leurs panneaux ont le brouillard coupé), le voile d'image passe par-dessus tout. Images fixes, seule leur
// place change.
import Phaser from 'phaser'
import type { DsAmbience } from '@shared/dsAmbience'

const DEPTH_BEHIND = -2000 // sous le décor : visible dans les vides
const DEPTH_GROUND = 0.0003 // sur le sol, sous les personnages
const DEPTH_TOP = 100.5 // sur la couche haute (masqué à sa forme)
const DEPTH_VEIL = 903 // sur tout le monde, sous les gouttes (905)
const BASE_LAYER = 0
const TOP_LAYER = 100
const DS_HALF_H = 96
const HALF_TILE = 8

export class DsAmbienceFx {
  private fog: Phaser.GameObjects.Container[] = []
  private veil: Phaser.GameObjects.Image[] = []
  private shapes: Phaser.GameObjects.Container[] = []
  private dead = false
  private keys: { fog?: string; veil?: string }

  constructor(private scene: Phaser.Scene, readonly data: DsAmbience, private hero: () => { x: number; y: number } | undefined) {
    const id = (png: string): string => `amb-${png.length}-${png.slice(-40)}`
    this.keys = { fog: data.fog && id(data.fog.png), veil: data.veil && id(data.veil.png) }
    for (const [key, png] of [[this.keys.fog, data.fog?.png], [this.keys.veil, data.veil?.png]] as const) {
      if (!key || !png || scene.textures.exists(key)) continue
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + key, () => this.place())
      scene.textures.addBase64(key, png)
    }
  }

  private ready(key: string | undefined): key is string {
    return !!key && this.scene.textures.exists(key)
  }

  // Brouillard d'une couche : limité aux pixels dessinés par les images de cette profondeur (les vides restent sans
  // brouillard, comme sur DS). Trois morceaux sous un seul masque : le dégradé et ses deux bords prolongés.
  private buildFog(key: string): void {
    const sc = this.scene
    const tex = sc.textures.get(key)
    const h = this.data.fog!.height
    if (!tex.has('first')) {
      tex.add('first', 0, 0, 0, 1, 1)
      tex.add('last', 0, 0, h - 1, 1, 1)
    }
    const webgl = sc.game.renderer.type === Phaser.WEBGL
    for (const [layer, depth] of [[BASE_LAYER, DEPTH_GROUND], [TOP_LAYER, DEPTH_TOP]] as const) {
      const images = sc.children.list.filter((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image && o.depth === layer && !o.getData('weather'))
      if (layer === TOP_LAYER && (!webgl || !images.length)) continue
      const parts = ['__BASE', 'first', 'last'].map((frame) => sc.add.image(0, 0, key, frame).setOrigin(0, 0))
      const box = sc.add.container(0, 0, parts).setDepth(depth).setData('weather', true)
      if (webgl && images.length) {
        const shape = sc.make.container({ x: 0, y: 0 }, false)
        for (const t of images) shape.add(sc.make.image({ x: t.x, y: t.y, key: t.texture.key, add: false }).setOrigin(t.originX, t.originY).setScale(t.scaleX, t.scaleY))
        box.setMask(new Phaser.Display.Masks.BitmapMask(sc, shape))
        this.shapes.push(shape)
      }
      this.fog.push(box)
    }
  }

  /** `on` : la météo affichée est celle de l'ambiance. */
  place(on = true): void {
    if (this.dead) return
    const v = this.scene.cameras.main.worldView
    const hero = this.hero()
    const at = hero ? hero.y - HALF_TILE : v.centerY
    const { fog, veil } = this.data
    if (fog && this.ready(this.keys.fog)) {
      if (!this.fog.length) this.buildFog(this.keys.fog)
      // au-delà de l'écran DS, la première et la dernière ligne sont prolongées
      const top = Math.round(at - fog.top)
      const y0 = Math.min(top, Math.floor(v.y) - 2)
      const y1 = Math.max(top + fog.height, Math.ceil(v.bottom) + 2)
      this.stretch(Math.floor(v.x) - 2, Math.ceil(v.width) + 4, top, y0, y1, fog.height)
    }
    if (veil && this.ready(this.keys.veil)) this.tile(veil, this.keys.veil, v, at)
    for (const o of [...this.fog, ...this.veil]) o.setVisible(on)
  }

  private stretch(x: number, w: number, top: number, y0: number, y1: number, h: number): void {
    for (const box of this.fog) {
      const [main, before, after] = box.list as Phaser.GameObjects.Image[]
      main.setPosition(x, top).setDisplaySize(w, h)
      before.setPosition(x, y0).setDisplaySize(w, Math.max(0.001, top - y0))
      after.setPosition(x, top + h).setDisplaySize(w, Math.max(0.001, y1 - top - h))
    }
  }

  private tile(veil: NonNullable<DsAmbience['veil']>, key: string, v: Phaser.Geom.Rectangle, at: number): void {
    // fond : calé sur le haut de l'écran DS ; forêt : suit le décor (entièrement en x, aux 3/4 en y) ; sinon fixe à l'écran
    const ox = veil.drift ? 0 : v.x
    const oy = veil.drift ? v.y / 4 : veil.behind ? Math.min(at - DS_HALF_H, v.y) : v.y
    const x0 = Math.floor((v.x - ox) / veil.w) * veil.w + ox
    const y0 = Math.floor((v.y - oy) / veil.h) * veil.h + oy
    const cols = Math.ceil(v.width / veil.w) + 1
    const rows = veil.behind ? 1 : Math.ceil(v.height / veil.h) + 1
    while (this.veil.length < cols * rows) this.veil.push(this.scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(veil.behind ? DEPTH_BEHIND : DEPTH_VEIL).setAlpha(veil.alpha).setData('weather', true))
    this.veil.forEach((o, i) => o.setPosition(Math.floor(x0 + (i % cols) * veil.w), Math.floor((veil.behind ? oy : y0) + Math.floor(i / cols) * veil.h)))
  }

  destroy(): void {
    this.dead = true
    for (const o of [...this.fog, ...this.veil]) o.destroy()
    for (const o of this.shapes) o.destroy()
    this.shapes = []
    this.fog = []
    this.veil = []
  }
}
