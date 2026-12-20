// Paillettes du tapis brillant (planche de la ROM lue par main/gbaSbSparkle) : un sprite posé sur la case, animé image par image.
// Tout échec (image absente, vieux cache) = rien à l'écran : la clochette et le jeu continuent.
import Phaser from 'phaser'
import { animFrame, type LavaSheet } from '@shared/lavaFx'

const KEY = 'sbsparkle'
const FRAME_MS = 1000 / 60
let cached: Promise<{ sheet: LavaSheet; png: string } | null> | null = null

export async function playSparkle(scene: Phaser.Scene, x: number, y: number, depth: number, frames: number): Promise<void> {
  try {
    cached ??= window.api.getSbSparkle().catch(() => null)
    const d = await cached
    if (!d || !scene.sys.isActive()) return
    if (!scene.textures.exists(KEY)) {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image()
        i.onload = () => res(i)
        i.onerror = () => rej(new Error('image'))
        i.src = d.png
      })
      const tex = scene.textures.addImage(KEY, img)
      if (!tex) return
      for (let i = 0; i < d.sheet.frames; i++) tex.add(i, 0, i * 16, 0, 16, 16)
    }
    const sprite = scene.add.sprite(x, y, KEY, 0).setDepth(depth)
    let t = 0
    await new Promise<void>((done) => {
      const timer = scene.time.addEvent({
        delay: FRAME_MS,
        loop: true,
        callback: () => {
          const f = animFrame(d.sheet, t)
          if (!scene.sys.isActive() || t >= frames || f === null) {
            timer.remove()
            sprite.destroy()
            done()
            return
          }
          sprite.setFrame(f)
          t++
        }
      })
    })
  } catch {
    // pas de paillettes
  }
}
