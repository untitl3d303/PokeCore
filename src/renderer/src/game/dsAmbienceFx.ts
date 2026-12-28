// Ambiances de Platine à l'écran (main/nds/gen4/gen4Ambience). Comme sur DS : le brouillard touche le décor et les
// personnages selon leur profondeur (dsFogLayer), le voile d'image, fixe, passe par-dessus tout.
import Phaser from 'phaser'
import type { DsAmbience } from '@shared/dsAmbience'
import type { SharpMap } from '@shared/sharpDecor'
import { DsFogLayer } from './dsFogLayer'

const DEPTH_BEHIND = -2000 // sous le décor : visible dans les vides
const DEPTH_VEIL = 903 // sur tout le monde, sous les gouttes (905)
const DS_HALF_H = 96
const HALF_TILE = 8

export class DsAmbienceFx {
  private fog?: DsFogLayer
  private veil: Phaser.GameObjects.Image[] = []
  private dead = false
  private key?: string

  constructor(private scene: Phaser.Scene, readonly data: DsAmbience, map: SharpMap | undefined, private hero: () => Phaser.GameObjects.Sprite | undefined) {
    if (data.fog) this.fog = new DsFogLayer(scene, data.fog, map, hero)
    const png = data.veil?.png
    if (!png) return
    this.key = `amb-${png.length}-${png.slice(-40)}`
    if (scene.textures.exists(this.key)) return
    scene.textures.once(Phaser.Textures.Events.ADD_KEY + this.key, () => this.place())
    scene.textures.addBase64(this.key, png)
  }

  private ready(key: string | undefined): key is string {
    return !!key && this.scene.textures.exists(key)
  }

  /** `on` : la météo affichée est celle de l'ambiance. */
  place(on = true): void {
    if (this.dead) return
    this.fog?.place(on)
    const { veil } = this.data
    const v = this.scene.cameras.main.worldView
    const hero = this.hero()
    if (veil && this.ready(this.key)) this.tile(veil, this.key, v, hero ? hero.y - HALF_TILE : v.centerY)
    for (const o of this.veil) o.setVisible(on)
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
    this.fog?.destroy()
    for (const o of this.veil) o.destroy()
    this.veil = []
  }
}
