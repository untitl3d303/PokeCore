import Phaser from 'phaser'
import { liftOf } from './liftSprite'
import { BLOB_DIR_INDEX, SURF_BLOB_ID, surfBobAt, type BlobDir } from '@shared/fieldFx'

type Dir = keyof typeof BLOB_DIR_INDEX
export const BLOB_KEY = `spr-${SURF_BLOB_ID}`

// Monture de Surf (effet de terrain 8 de la ROM) sous un personnage assis sur sa planche de Surf.
// Comme le jeu : centre de la monture 8 px sous le centre du personnage (sprite 16x32 posé sur ses pieds),
// les deux flottent ensemble (surfBobAt). Suit le personnage après chaque image (événement postupdate).
export class SurfBlob {
  private img: Phaser.GameObjects.Sprite
  private t = 0
  private readonly onUpdate = (_time: number, delta: number): void => this.tick(delta)

  constructor(
    private scene: Phaser.Scene,
    private rider: Phaser.GameObjects.Sprite,
    private dirs: BlobDir[],
    private state: () => { on: boolean; dir: Dir }
  ) {
    this.img = scene.add.sprite(rider.x, rider.y, BLOB_KEY, 0).setVisible(false)
    scene.events.on('postupdate', this.onUpdate)
    rider.once('destroy', () => this.destroy())
    this.tick(0)
  }

  private tick(delta: number): void {
    if (!this.rider.active || !this.img.active) return this.destroy()
    const { on, dir } = this.state()
    if (!on) {
      if (this.img.visible) {
        this.img.setVisible(false)
        this.rider.setOrigin(0.5, 1 + liftOf(this.rider) / this.rider.height)
      }
      this.t = 0
      return
    }
    this.t += (delta * 60) / 1000
    const bob = surfBobAt(this.t)
    const d = this.dirs[BLOB_DIR_INDEX[dir]] ?? this.dirs[0]
    this.img.setVisible(true).setFrame(d.frame).setFlipX(d.flip)
    this.img.setAlpha(this.rider.alpha)
    this.img.setPosition(this.rider.x, this.rider.y - 8 + bob - liftOf(this.rider)).setDepth(this.rider.depth - 0.000001)
    this.rider.setOrigin(0.5, 1 - (bob - liftOf(this.rider)) / this.rider.height)
  }

  destroy(): void {
    this.scene.events.off('postupdate', this.onUpdate)
    if (this.img.active) this.img.destroy()
  }
}
