// Cendres volcaniques à l'écran (Route 113) : le sprite 64×64 de la ROM répété (5 × 4 sprites identiques de l'écran GBA =
// un motif sans fin) fixé au décor, qui descend d'1 px toutes les 6 images ; 2 images de feuille qui alternent. Au-dessus
// du décor et des personnages (priorité 1). Fondu d'arrivée : transparence 0/16 -> 16/0, un cran par image.
import Phaser from 'phaser'
import { ashFrame, ashOffsetY, type WeatherAsh } from '@shared/weather'

const KEY = 'weather-ash'
const DEPTH = 900

export class AshFx {
  private tile: Phaser.GameObjects.TileSprite | null = null
  private frames = 0
  private eva = 0
  private target = 16
  private shown = -1
  dead = false

  constructor(private scene: Phaser.Scene, sheet: string, private meta: WeatherAsh, instant: boolean) {
    if (instant) this.eva = 16
    const build = (): void => {
      if (this.dead) return
      const tex = scene.textures.get(KEY)
      this.meta.frames.forEach((_, i) => {
        if (!tex.has('f' + i)) tex.add('f' + i, 0, 0, i * 64, 64, 64)
      })
      this.tile = scene.add.tileSprite(0, 0, 64, 64, KEY, 'f0').setOrigin(0, 0).setDepth(DEPTH)
      this.tile.setData('weather', true)
      this.place()
    }
    if (scene.textures.exists(KEY)) build()
    else {
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + KEY, build)
      scene.textures.addBase64(KEY, sheet)
    }
  }

  stop(animate: boolean): void {
    this.target = 0
    if (!animate) this.destroy()
  }

  resume(): void {
    this.target = 16
  }

  destroy(): void {
    this.dead = true
    this.tile?.destroy()
    this.tile = null
  }

  frame(): void {
    this.frames++
    if (this.eva !== this.target) this.eva += this.eva < this.target ? 1 : -1
    if (this.eva === 0 && this.target === 0) this.destroy()
  }

  place(): void {
    if (!this.tile) return
    const v = this.scene.cameras.main.worldView
    const x0 = Math.floor(v.x) - 64
    const y0 = Math.floor(v.y) - 64
    const w = Math.ceil(v.width) + 128
    const h = Math.ceil(v.height) + 128
    if (this.tile.width !== w || this.tile.height !== h) this.tile.setSize(w, h)
    this.tile.setPosition(x0, y0)
    this.tile.setTilePosition(x0, y0 - ashOffsetY(this.frames))
    const f = ashFrame(this.meta.frames, this.frames)
    if (f !== this.shown) {
      this.shown = f
      this.tile.setFrame('f' + f)
    }
    this.tile.setAlpha(this.eva / 16)
  }
}
