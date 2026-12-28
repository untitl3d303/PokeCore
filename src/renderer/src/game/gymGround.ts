// Joliberges : le décor de la carte est le rez-de-chaussée. Vu d'un étage, il est plus bas et plus petit ; ses images
// (l'habituelle et les pièces nettes, qui arrivent au fil de l'eau) sont replacées à chaque image, puis remises en place.
import type Phaser from 'phaser'

type Img = Phaser.GameObjects.Image
interface Home { x: number; y: number; sx: number; sy: number; visible: boolean; texture: Phaser.Textures.Texture; filter: number }

const LINEAR = 0 // Phaser.Textures.FilterMode : réduite, une image nette point par point scintille
const SEAM = 0.6 // les pièces se recouvrent d'un rien : pas de trait entre elles

export class GymGround {
  private homes = new Map<Img, Home>()

  constructor(private scene: Pick<Phaser.Scene, 'children'>) {}

  /** `place` : où va un point du décor ; `scale` : sa taille. */
  show(place: (at: [number, number]) => [number, number], scale: number): void {
    for (const img of this.homes.keys()) if (!img.scene) this.homes.delete(img) // pièce rendue
    for (const o of this.scene.children.list as Img[]) {
      if (o.type !== 'Image' && o.type !== 'Sprite') continue
      const top = o.depth >= 100 && o.depth < 101 // ce qui passe devant les personnages du rez-de-chaussée
      if (!top && !(o.depth >= 0 && o.depth <= 0.001)) continue
      let home = this.homes.get(o)
      if (!home) {
        this.homes.set(o, (home = { x: o.x, y: o.y, sx: o.scaleX, sy: o.scaleY, visible: o.visible, texture: o.texture, filter: o.texture.source[0]?.scaleMode ?? 1 }))
        o.texture.setFilter(LINEAR)
      }
      const [x, y] = place([home.x, home.y])
      o.setPosition(x, y).setScale(home.sx * scale + SEAM / o.width, home.sy * scale + SEAM / o.height)
      if (top) o.setVisible(false)
    }
  }

  /** Retour au rez-de-chaussée (ou carte quittée : les images communes reprennent leur netteté). */
  reset(): void {
    for (const [o, home] of this.homes) {
      if (home.texture.source?.length) home.texture.setFilter(home.filter) // l'image d'une scène finie n'est plus là, sa texture si
      if (o.scene) o.setPosition(home.x, home.y).setScale(home.sx, home.sy).setVisible(home.visible)
    }
    this.homes.clear()
  }
}
