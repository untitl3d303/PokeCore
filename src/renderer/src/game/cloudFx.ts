// Nuages (Route 120, météo 1) : 3 sprites 64×64 de la ROM posés sur des cases de la carte, qui dérivent d'1 px toutes les 2
// images vers la gauche (comme le jeu : ils quittent la vue puis plus rien). Mélange du jeu nuage × eva/16 + décor × evb/16 :
// décor assombri sous la forme du nuage (masque noir) puis nuage ajouté. Passent sous les personnages (priorité 3).
import Phaser from 'phaser'
import { stepBlend, type BlendAnim } from '@shared/weather'
import { cloudShift, type WeatherClouds } from '@shared/weatherMore'

const KEY = 'weather-clouds'
const TILE = 16

export class CloudFx {
  private mul: Phaser.GameObjects.Image[] = []
  private add: Phaser.GameObjects.Image[] = []
  private blend: BlendAnim
  private frames = 0
  private target: { eva: number; evb: number }
  dead = false

  constructor(private scene: Phaser.Scene, sheet: string, private meta: WeatherClouds, instant: boolean) {
    this.target = { eva: meta.eva, evb: meta.evb }
    this.blend = { eva: instant ? meta.eva : 0, evb: instant ? meta.evb : 16, targetEva: meta.eva, targetEvb: meta.evb, delay: 1, frame: 0, updates: 0 }
    const build = (): void => {
      if (this.dead) return
      const mk = KEY + '-mask'
      if (!scene.textures.exists(mk)) {
        const src = scene.textures.get(KEY).getSourceImage() as HTMLImageElement
        const cv = scene.textures.createCanvas(mk, 64, 64)
        if (!cv) return
        cv.context.drawImage(src, 0, 0)
        const img = cv.context.getImageData(0, 0, 64, 64)
        for (let i = 0; i < img.data.length; i += 4) {
          const on = img.data[i + 3] > 0
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 0
          img.data[i + 3] = on ? 255 : 0
        }
        cv.context.putImageData(img, 0, 0)
        cv.refresh()
      }
      for (let i = 0; i < meta.spots.length; i++) {
        this.mul.push(scene.add.image(0, 0, mk).setDepth(0.0001).setBlendMode(Phaser.BlendModes.MULTIPLY).setData('weather', true))
        this.add.push(scene.add.image(0, 0, KEY).setDepth(0.0002).setBlendMode(Phaser.BlendModes.ADD).setData('weather', true))
      }
      this.place()
    }
    if (scene.textures.exists(KEY)) build()
    else {
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + KEY, build)
      scene.textures.addBase64(KEY, sheet)
    }
  }

  // Fin des nuages : retour à 0/16 puis plus rien.
  stop(animate: boolean): void {
    this.target = { eva: 0, evb: 16 }
    this.blend = { ...this.blend, targetEva: 0, targetEvb: 16, frame: 0, updates: 0 }
    if (!animate) this.destroy()
  }

  resume(): void {
    this.target = { eva: this.meta.eva, evb: this.meta.evb }
    this.blend = { ...this.blend, targetEva: this.meta.eva, targetEvb: this.meta.evb, frame: 0, updates: 0 }
  }

  destroy(): void {
    this.dead = true
    for (const o of [...this.mul, ...this.add]) o.destroy()
    this.mul = []
    this.add = []
  }

  frame(): void {
    this.frames++
    this.blend = stepBlend(this.blend)
    if (this.target.eva === 0 && this.blend.eva === 0 && this.blend.evb === 16) this.destroy()
  }

  place(): void {
    this.meta.spots.forEach((s, i) => {
      const x = s.x * TILE + TILE / 2 - cloudShift(this.frames)
      const y = s.y * TILE + TILE / 2
      this.mul[i]?.setPosition(x, y).setAlpha(1 - this.blend.evb / 16)
      this.add[i]?.setPosition(x, y).setAlpha(this.blend.eva / 16)
    })
  }
}
