// Bulles des fonds marins (météo 14) : sprites 8×8 de la ROM qui naissent aux positions de la liste du jeu, montent de 3 px
// par image en ondulant (shared/weatherMore : stepBubbles). Positions en repère de l'écran GBA 240×160 (centre du sprite) :
// ancrées au décor (comme dans le jeu : la colonne reste en place quand on marche). Au-dessus du décor
// (priorité 1 du jeu) ; fin de la météo : plus de naissance, celles en route finissent leur montée.
import Phaser from 'phaser'
import { bubbleFrame, newSpawner, stepBubbles, type Bubble, type BubbleSpawner, type WeatherBubbles } from '@shared/weatherMore'

const KEY = 'weather-bubbles'
const DEPTH = 902
const GBA_W = 240
const GBA_H = 160
const WRAP = 512 // les abscisses du jeu bouclent sur 512 px

export class BubbleFx {
  private live: Bubble[] = []
  private spawner: BubbleSpawner
  private sprites: Phaser.GameObjects.Image[] = []
  private spawning = true
  private ready = false
  private originX: number | null = null
  dead = false

  constructor(private scene: Phaser.Scene, sheet: string, private meta: WeatherBubbles) {
    this.spawner = newSpawner(meta)
    const build = (): void => {
      if (this.dead) return
      const tex = scene.textures.get(KEY)
      meta.frames.forEach((_, i) => {
        if (!tex.has('b' + i)) tex.add('b' + i, 0, 0, i * 8, 8, 8)
      })
      this.ready = true
    }
    if (scene.textures.exists(KEY)) build()
    else {
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + KEY, build)
      scene.textures.addBase64(KEY, sheet)
    }
  }

  stop(animate: boolean): void {
    this.spawning = false
    if (!animate) this.destroy()
  }

  resume(): void {
    this.spawning = true
  }

  destroy(): void {
    this.dead = true
    for (const s of this.sprites) s.destroy()
    this.sprites = []
    this.live = []
  }

  // v = vue de la caméra : une bulle naît à l'ordonnée de l'écran GBA de départ (centré sur la vue) puis reste accrochée au décor
  frame(v: Phaser.Geom.Rectangle): void {
    if (this.dead || !this.ready) return
    const r = stepBubbles(this.meta, this.spawner, this.live, this.spawning, v.y + v.height / 2 - GBA_H / 2)
    this.spawner = r.spawner
    this.live = r.live
    if (!this.spawning && this.live.length === 0) this.destroy()
  }

  // v = vue de la caméra (monde). Colonnes accrochées au décor (abscisse du jeu sur 512 px qui bouclent, repère posé à l'arrivée) :
  // chaque bulle est dessinée à chaque tour de 512 px qui passe dans la vue.
  place(v: Phaser.Geom.Rectangle): void {
    if (this.dead || !this.ready) return
    this.originX ??= v.x + v.width / 2 - GBA_W / 2
    const ox = this.originX
    const copies: { x: number; y: number; b: Bubble }[] = []
    for (const b of this.live) {
      const wx = ox + b.x + b.x2 - 4
      const first = Math.ceil((v.x - 8 - wx) / WRAP)
      for (let k = first; wx + k * WRAP < v.right + 8; k++) copies.push({ x: wx + k * WRAP + 4, y: b.ay + b.y, b })
    }
    while (this.sprites.length < copies.length) this.sprites.push(this.scene.add.image(0, 0, KEY, 'b0').setDepth(DEPTH).setData('weather', true))
    while (this.sprites.length > copies.length) this.sprites.pop()?.destroy()
    copies.forEach((c, i) => this.sprites[i].setFrame('b' + bubbleFrame(this.meta.frames, c.b.age)).setPosition(c.x, c.y))
  }
}
