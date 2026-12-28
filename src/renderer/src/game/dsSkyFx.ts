// Météo DS à l'écran (main/nds/gen4/gen4Weather) : gouttes et flocons tirés au hasard sur la vue, voile répété qui défile.
import Phaser from 'phaser'
import type { DsSky } from '@shared/dsSky'
import { audio } from '../audio'

const DEPTH = 905
const MARGIN = 48

interface Drop {
  s: Phaser.GameObjects.Image
  x: number // position dans la vue
  y: number
  phase: number
  speed: number
  life: number // images restantes d'un éclat (twinkle)
}

const wrap = (v: number, size: number): number => ((v % size) + size) % size

export class DsSkyFx {
  private drops: Drop[] = []
  private veil: Phaser.GameObjects.Image[] = []
  private frames = 0
  dead = false

  constructor(private scene: Phaser.Scene, readonly sky: DsSky, private key: string) {
    const urls = [...(sky.drops?.images ?? []), ...(sky.layer ? [sky.layer.png] : [])]
    let left = 0
    urls.forEach((url, i) => {
      const k = `${key}-${i}`
      if (scene.textures.exists(k)) return
      left++
      scene.textures.once(Phaser.Textures.Events.ADD_KEY + k, () => {
        if (--left === 0) this.build()
      })
      scene.textures.addBase64(k, url)
    })
    if (left === 0) this.build()
  }

  private build(): void {
    if (this.dead) return
    const d = this.sky.drops
    if (!d) return
    const v = this.scene.cameras.main.worldView
    this.drops = Array.from({ length: d.count }, (_, i) => {
      const s = this.scene.add.image(0, 0, `${this.key}-${i % d.images.length}`).setDepth(DEPTH)
      s.setData('weather', true)
      return { s, x: Math.random() * (v.width + MARGIN * 2), y: Math.random() * (v.height + MARGIN * 2), phase: Math.random() * 6.28, speed: 0.75 + Math.random() * 0.5, life: d.twinkle ? Math.random() * d.twinkle[1] : 0 }
    })
  }

  frame(): void {
    const d = this.sky.drops
    if (this.dead) return
    this.frames++
    if (d)
      for (const p of this.drops) {
        p.x += d.vx * p.speed
        p.y += d.vy * p.speed
        if (d.twinkle && --p.life <= 0) this.relight(p, d)
      }
    if (this.sky.flash && Math.random() < 1 / 420) {
      // un coup sur trois gronde longuement (supposé : décompilation)
      const long = Math.random() < 1 / 3
      this.scene.cameras.main.flash(long ? 400 : 180, 255, 255, 255)
      const se = this.sky.thunder?.[long ? 0 : 1]
      if (se) void audio.playSe(se)
    }
  }

  // éclat éteint : il se rallume ailleurs, avec une autre image
  private relight(p: Drop, d: NonNullable<DsSky['drops']>): void {
    const [min, max] = d.twinkle!
    p.life = min + Math.random() * (max - min)
    p.x = Math.random() * 4096
    p.y = Math.random() * 4096
    p.s.setTexture(`${this.key}-${Math.floor(Math.random() * d.images.length)}`)
  }

  place(): void {
    if (this.dead) return
    const v = this.scene.cameras.main.worldView
    const d = this.sky.drops
    if (d)
      for (const p of this.drops) {
        const x = wrap(p.x + Math.sin(p.phase + this.frames / 24) * d.sway, v.width + MARGIN * 2)
        const y = wrap(p.y, v.height + MARGIN * 2)
        p.s.setPosition(Math.round(v.x + x - MARGIN), Math.round(v.y + y - MARGIN))
      }
    const l = this.sky.layer
    const k = `${this.key}-${d?.images.length ?? 0}`
    if (!l || !this.scene.textures.exists(k)) return
    const cols = Math.ceil(v.width / 256) + 2
    const rows = Math.ceil(v.height / 192) + 2
    while (this.veil.length < cols * rows) this.veil.push(this.scene.add.image(0, 0, k).setOrigin(0, 0).setDepth(DEPTH - 1).setAlpha(l.alpha).setData('weather', true))
    const ox = wrap(l.vx * this.frames, 256)
    const oy = wrap(l.vy * this.frames, 192)
    this.veil.forEach((s, i) => s.setPosition(Math.floor(v.x) + (i % cols) * 256 - 256 + ox, Math.floor(v.y) + Math.floor(i / cols) * 192 - 192 + oy))
  }

  destroy(): void {
    this.dead = true
    for (const p of this.drops) p.s.destroy()
    for (const s of this.veil) s.destroy()
    this.drops = []
    this.veil = []
  }
}
