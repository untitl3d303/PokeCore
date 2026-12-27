import Phaser from 'phaser'
import { liftOf, nudgeOf } from './liftSprite'
import { BLOB_DIR_INDEX, SURF_BLOB_ID, surfBobAt, type BlobDir } from '@shared/fieldFx'

type Dir = keyof typeof BLOB_DIR_INDEX
export const BLOB_KEY = `spr-${SURF_BLOB_ID}`

// Saut pour monter sur la monture ou en descendre (les deux jeux, consoles DS comprises) :
// une case en 16 images GBA, 12 px de haut.
export const SURF_HOP = { dur: 16, arc: 12 }

// Monture de Surf (effet de terrain 8 de la ROM) sous un personnage assis sur sa planche de Surf.
// Comme le jeu : centre de la monture 8 px sous le centre du personnage (sprite 16x32 posé sur ses pieds),
// les deux flottent ensemble (surfBobAt). Suit le personnage après chaque image (événement postupdate).
export class SurfBlob {
  private img: Phaser.GameObjects.Sprite
  private t = 0
  private held: { x: number; y: number; dir: Dir; bob: boolean; depth: number } | null = null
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

  // Pendant un saut : la monture attend seule, pieds de sa case en (x, y). `bob` : elle flotte (à la descente).
  hold(x: number, y: number, dir: Dir, bob: boolean, depth: number): void {
    this.held = { x, y: y - liftOf(this.rider), dir, bob, depth }
    this.t = 0
    this.rider.setOrigin(0.5, 1 + liftOf(this.rider) / this.rider.height)
    this.tick(0)
  }

  release(): void {
    if (!this.held) return
    this.held = null
    this.tick(0)
  }

  private tick(delta: number): void {
    if (!this.rider.active || !this.img.active) return this.destroy()
    const held = this.held
    if (held) {
      this.t += (delta * 60) / 1000
      const h = this.dirs[BLOB_DIR_INDEX[held.dir]] ?? this.dirs[0]
      this.img.setVisible(true).setFrame(h.frame).setFlipX(h.flip).setAlpha(this.rider.alpha)
      this.img.setPosition(held.x, held.y - 8 + (held.bob ? surfBobAt(this.t) : 0))
      this.img.setDepth(Math.min(held.depth, this.rider.depth) - 0.000001) // toujours sous celui qui saute
      return
    }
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
    const [dx, dy] = nudgeOf(this.rider)
    this.rider.setOrigin(0.5 - dx / this.rider.width, 1 - (bob + dy - liftOf(this.rider)) / this.rider.height)
  }

  destroy(): void {
    this.scene.events.off('postupdate', this.onUpdate)
    if (this.img.active) this.img.destroy()
  }
}
