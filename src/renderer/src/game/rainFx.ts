// Pluie à l'écran (météos 3, 5 et 13) : les gouttes de la ROM (24 sprites 16 x 32 au plus), simulées par shared/rainDrops.
// Au-dessus du décor et des personnages (priorité 1 du jeu). La goutte tombe en diagonale, fixée à l'écran, puis son
// éclaboussure reste dans le décor.
import Phaser from 'phaser'
import { RAIN_SPRITES, dropView, newDrop, stepCount, stepDrop, type Drop, type RainCount } from '@shared/rainDrops'
import type { WeatherRain, WeatherRainSheet } from '@shared/weather'

const KEY = 'weather-rain'
const DEPTH = 905

export class RainFx {
  private drops: Drop[]
  private sprites: Phaser.GameObjects.Sprite[] = []
  private count: RainCount = { shown: 0, timer: 0 }
  private target = 0
  dead = false

  constructor(private scene: Phaser.Scene, sheet: string, private meta: WeatherRainSheet, private rain: WeatherRain, instant: boolean) {
    this.drops = Array.from({ length: RAIN_SPRITES }, (_, i) => newDrop(i, meta, rain.downpour))
    this.target = rain.drops
    if (instant) {
      // entrée sur la carte : les gouttes sont déjà toutes là (le jeu fait tourner l'initialisation d'un trait)
      for (let i = 0; i < rain.drops; i++) this.drops[i].active = true
      this.count = { shown: rain.drops, timer: 0 }
    }
    const build = (): void => {
      if (this.dead) return
      const tex = scene.textures.get(KEY)
      for (let f = 0; f < meta.frames; f++) if (!tex.has('r' + f)) tex.add('r' + f, 0, 0, f * 32, 16, 32)
      this.sprites = this.drops.map(() => {
        const s = scene.add.sprite(0, 0, KEY, 'r0').setDepth(DEPTH).setVisible(false)
        s.setData('weather', true)
        return s
      })
    }
    if (scene.textures.exists(KEY)) build()
    else {
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + KEY, build)
      scene.textures.addBase64(KEY, sheet)
    }
  }

  // Nouvelle météo de pluie sur place (pluie -> averse...) : les gouttes restent, leur vitesse change.
  resume(rain: WeatherRain): void {
    this.rain = rain
    this.target = rain.drops
  }

  // Fin de la pluie : les gouttes disparaissent une par une (animate) ou tout de suite.
  stop(animate: boolean): void {
    this.target = 0
    if (!animate) this.destroy()
  }

  destroy(): void {
    this.dead = true
    for (const s of this.sprites) s.destroy()
    this.sprites = []
  }

  // Une image du jeu ; cam = coin haut-gauche de la vue (pixels).
  frame(camX: number, camY: number): void {
    if (this.dead) return
    this.count = stepCount(this.count, this.target, this.rain.delay, this.drops)
    for (const d of this.drops) stepDrop(d, this.meta, this.rain.downpour, camX, camY)
    if (this.target === 0 && this.count.shown === 0) this.destroy()
  }

  place(camX: number, camY: number): void {
    this.drops.forEach((d, i) => {
      const s = this.sprites[i]
      if (!s) return
      s.setVisible(d.visible)
      if (!d.visible) return
      const v = dropView(d, this.meta, camX, camY)
      s.setFrame('r' + v.frame)
      s.setPosition(v.x, v.y)
    })
  }
}
