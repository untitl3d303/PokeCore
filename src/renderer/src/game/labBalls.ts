// Les Balls posées sur la machine du labo d'Orme : redemandées à l'arrivée dans la salle et après le choix.
import type MapScene from './MapScene'
import { decodeCached } from './neighbors'

const shown = new WeakMap<MapScene, Phaser.GameObjects.Image[]>()

export async function showLabBalls(scene: MapScene | null, at: { group: number; index: number } | null): Promise<void> {
  if (!scene || !at) return
  try {
    const lab = await window.api.johtoLabBalls(at.group, at.index)
    if (!lab) return
    const images = await Promise.all(lab.balls.slice(0, lab.count).map((b) => decodeCached(b.pngBase64)))
    if (!scene.sys.isActive()) return
    shown.get(scene)?.forEach((s) => s.destroy())
    shown.set(
      scene,
      images.map((image, i) => {
        const key = `lab-ball-${i}`
        if (!scene.textures.exists(key)) scene.textures.addImage(key, image)
        const b = lab.balls[i]
        // même règle de profondeur que les personnages : devant la machine, derrière qui passe plus bas
        return scene.add.image(b.x, b.y, key).setOrigin(0, 0).setDepth((b.y + image.height) / 1000)
      })
    )
  } catch (e) {
    console.warn('Balls du labo absentes', e)
  }
}
