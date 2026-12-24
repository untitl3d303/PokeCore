// Un effet de terrain à l'écran : une image de la ROM qui joue sa séquence.
import Phaser from 'phaser'
import { fxFrameAt, type StepFxSheet } from '@shared/stepFxRules'
import { fxKey, type StepFxAssets } from './stepFxAssets'

export const GBA_MS = 1000 / 59.7275

export class FxSprite {
  readonly img: Phaser.GameObjects.Sprite
  t = 0 // images GBA écoulées
  private readonly sheet: StepFxSheet

  private constructor(scene: Phaser.Scene, sheet: StepFxSheet, id: number, private anim: number) {
    this.sheet = sheet
    this.img = scene.add.sprite(0, 0, fxKey(id), 0)
    this.show()
  }

  static make(scene: Phaser.Scene, assets: StepFxAssets, id: number, anim = 0): FxSprite | null {
    const sheet = assets.meta.sheets[id]
    return sheet && scene.textures.exists(fxKey(id)) ? new FxSprite(scene, sheet, id, anim) : null
  }

  private frames(): StepFxSheet['anims'][number] {
    return this.sheet.anims[this.anim] ?? this.sheet.anims[0]
  }

  private show(): { index: number; done: boolean } {
    const at = fxFrameAt(this.frames(), this.t)
    this.img.setFrame(at.frame.f).setFlip(!!at.frame.h, !!at.frame.v)
    return at
  }

  restart(anim = this.anim): void {
    this.anim = anim
    this.t = 0
    this.show()
  }

  end(): void {
    this.t = 1e6
    this.show()
  }

  // Même instant qu'un autre effet du même type (deux moitiés d'une touffe).
  copyTime(from: FxSprite): void {
    this.t = from.t
    this.show()
  }

  // Avance la séquence ; index : commande en cours, done : finie (dernière image gardée).
  tick(delta: number): { index: number; done: boolean } {
    this.t += delta / GBA_MS
    return this.show()
  }

  // Centre de l'image en (x, y), monté de `lift` pixels (relief).
  place(x: number, y: number, depth: number, lift = 0): void {
    this.img.setPosition(x, y - lift).setDepth(depth)
  }

  destroy(): void {
    this.img.destroy()
  }
}
