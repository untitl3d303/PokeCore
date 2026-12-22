// Reflets dans l'eau et sur la glace : copie renversée du personnage, visible seulement sur les cases qui reflètent.
import Phaser from 'phaser'
import { liftOf } from './liftSprite'
import { reflectTexture } from './stepFxReflectTex'
import { GBA_MS } from './stepFxSprites'
import type { StepFxReflect } from '@shared/stepFxRules'
import type { FxActor } from './stepFxLayer'

const TILE = 16

interface Shown {
  img: Phaser.GameObjects.Image
  g: Phaser.GameObjects.Graphics
  at: string
}

export class StepFxReflections {
  private shown = new Map<Phaser.GameObjects.Sprite, Shown>()

  // cellRows : pixels visibles d'une case (16 lignes de bits), null = rien ne s'y reflète
  constructor(private scene: Phaser.Scene, private cellRows: (x: number, y: number) => number[] | null) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const s of this.shown.values()) s.g.destroy()
      this.shown.clear()
    })
  }

  // Masque limité aux cases autour du reflet, redessiné seulement quand il change de case.
  private remask(r: Shown, x: number, y: number): void {
    const at = `${x},${y}`
    if (r.at === at) return
    r.at = at
    r.g.clear()
    r.g.fillStyle(0xffffff)
    for (let cy = y - 1; cy <= y + 3; cy++)
      for (let cx = x - 2; cx <= x + 2; cx++) {
        const rows = this.cellRows(cx, cy)
        if (!rows) continue
        if (rows.every((v) => v === 0xffff)) {
          r.g.fillRect(cx * TILE, cy * TILE, TILE, TILE)
          continue
        }
        for (let j = 0; j < TILE; j++)
          for (let i = 0; i < TILE; i++) {
            if (!(rows[j] & (1 << i))) continue
            let n = 1
            while (i + n < TILE && rows[j] & (1 << (i + n))) n++
            r.g.fillRect(cx * TILE + i, cy * TILE + j, n, 1)
            i += n
          }
      }
  }

  update(a: FxActor, kind: 'water' | 'ice' | null, r?: StepFxReflect): void {
    if (!kind) return this.drop(a.sprite)
    const s = a.sprite
    let shown = this.shown.get(s)
    if (!shown) {
      const g = this.scene.make.graphics({}, false)
      const img = this.scene.add.image(0, 0, s.texture.key, s.frame.name).setOrigin(0.5, 0).setDepth(0.001).setMask(g.createGeometryMask())
      this.shown.set(s, (shown = { img, g, at: '' }))
    }
    const img = shown.img
    const twin = r ? reflectTexture(this.scene, s.texture, r) : null
    img.setTexture(twin ?? s.texture.key, s.frame.name)
    // l'eau ondule (largeur lue dans la ROM), la glace non
    const wave = kind === 'water' && r?.wave.length ? r.wave[Math.floor(this.scene.time.now / GBA_MS) % r.wave.length] : 256
    img.setScale((s.scaleX * wave) / 256, s.scaleY)
    img.setFlip(s.flipX, true)
    img.setPosition(s.x, a.y - liftOf(s) - 2 + (a.y - s.y))
    this.remask(shown, Math.floor(img.x / TILE), Math.floor(img.y / TILE))
    img.setAlpha((kind === 'ice' ? 0.45 : 0.6) * s.alpha)
    if (twin) img.clearTint()
    else img.setTint(0xb4ccf4) // personnage sans palette jumelle : teinte bleutée
  }

  drop(sprite: Phaser.GameObjects.Sprite): void {
    const shown = this.shown.get(sprite)
    if (!shown) return
    shown.img.clearMask(true)
    shown.img.destroy()
    shown.g.destroy()
    this.shown.delete(sprite)
  }
}
