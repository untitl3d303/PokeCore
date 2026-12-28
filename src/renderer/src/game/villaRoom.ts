// Villa de l'Aire de Détente : les meubles achetés, posés sur le décor (images tirées des modèles de la ROM).
import { spriteDepth } from '@shared/elevation'
import type { VillaPiece } from '@shared/dsGifts'

type Scene = Pick<import('phaser').Scene, 'add' | 'textures' | 'events'>

const LOW = 0.01 // accroché au mur : sous les personnages
const HIGH = 101 // lustre : devant tout

let seq = 0

export function drawVilla(scene: Scene, pieces: VillaPiece[] | undefined): void {
  const keys: string[] = []
  let alive = true
  for (const p of pieces ?? []) {
    const key = `villa${seq++}`
    const image = new Image()
    image.onload = () => {
      if (!alive || !scene.textures.addImage(key, image)) return
      keys.push(key)
      const depth = p.high ? HIGH : p.feet === null ? LOW : spriteDepth(p.feet, 3)
      scene.add.image(p.x - p.ax, p.y - p.ay, key).setOrigin(0, 0).setDepth(depth)
    }
    image.src = `data:image/png;base64,${p.png}`
  }
  scene.events.once('shutdown', () => {
    alive = false
    for (const key of keys) scene.textures.remove(key)
  })
}
