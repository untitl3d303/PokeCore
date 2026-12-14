// Tempête de sable à l'écran (Route 111) : grand sprite 64×64 de la ROM répété (5 × 4 sprites qui bouclent sur l'écran
// GBA = un motif sans fin) fixé au décor et poussé par le vent (shared/weather : stepSand), plus les tourbillons qui
// montent en spirale (coordonnées de l'écran GBA ramenées à la vue). Sprites de priorité 1 : au-dessus du décor du
// dessus et des personnages, sous l'obscurité des grottes. Fondu : transparence 0/16 -> 16/0, un cran par image.
import Phaser from 'phaser'
import { SAND_START, newSwirls, stepSand, stepSwirl, swirlOffset, type SandMotion, type SwirlState, type WeatherSand } from '@shared/weather'

const KEY = 'weather-sand'
const DEPTH = 900

export class SandFx {
  private tile: Phaser.GameObjects.TileSprite | null = null
  private swirlSprites: Phaser.GameObjects.Image[] = []
  private motion: SandMotion = { ...SAND_START }
  private swirls: SwirlState[]
  private eva = 0
  private target = 16
  dead = false

  constructor(private scene: Phaser.Scene, sheet: string, private meta: WeatherSand, instant: boolean) {
    this.swirls = newSwirls(meta.swirls)
    if (instant) this.eva = 16
    const build = (): void => {
      if (this.dead) return
      const tex = scene.textures.get(KEY)
      if (!tex.has('tile')) {
        tex.add('tile', 0, 0, 0, 64, 64)
        tex.add('swirl', 0, 0, 64, 32, 32)
      }
      this.tile = scene.add.tileSprite(0, 0, 64, 64, KEY, 'tile').setOrigin(0, 0).setDepth(DEPTH)
      this.tile.setData('weather', true)
      this.swirlSprites = this.swirls.map(() => scene.add.image(0, 0, KEY, 'swirl').setDepth(DEPTH).setData('weather', true))
      this.place()
    }
    if (scene.textures.exists(KEY)) build()
    else {
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + KEY, build)
      scene.textures.addBase64(KEY, sheet)
    }
  }

  // Fin de la tempête : fondu vers 0 puis plus rien.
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
    for (const s of this.swirlSprites) s.destroy()
    this.tile = null
    this.swirlSprites = []
  }

  frame(): void {
    this.motion = stepSand(this.motion)
    this.swirls = this.swirls.map(stepSwirl)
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
    this.tile.setTilePosition(x0 - (this.motion.x >> 8), y0 - (this.motion.y >> 8) - 32)
    const a = this.eva / 16
    this.tile.setAlpha(a)
    this.swirls.forEach((s, i) => {
      const img = this.swirlSprites[i]
      if (!img) return
      const o = swirlOffset(s)
      img.setVisible(s.delay < 0 && this.meta.swirls > 0)
      img.setPosition(Math.round(v.x + (s.x / 240) * v.width + o.dx), Math.round(v.y + (s.y / 160) * v.height + o.dy))
      img.setAlpha(a)
    })
  }
}
