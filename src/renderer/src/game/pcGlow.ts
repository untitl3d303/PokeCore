// PC de Sinnoh : la carte est une image (rien à changer case par case), l'écran qui s'allume est un reflet posé sur l'ordinateur,
// au même rythme que sur GBA (shared/pcAnim).
import Phaser from 'phaser'
import { PC_FLASH_STATES, PC_FLASH_TICKS } from '@shared/pcAnim'

/** Fait clignoter puis reste allumé ; `done` : fin du clignotement. Rend le reflet, à détruire à la fermeture. */
export function pcGlow(scene: Phaser.Scene, x: number, y: number, tickMs: number, done: () => void): Phaser.GameObjects.Rectangle {
  const glow = scene.add.rectangle(x * 16 + 8, y * 16 + 5, 10, 7, 0xbfefff).setBlendMode(Phaser.BlendModes.ADD).setDepth(101).setVisible(false)
  PC_FLASH_STATES.forEach((lit, k) => {
    scene.time.delayedCall((k + 1) * PC_FLASH_TICKS * tickMs, () => {
      if (glow.scene) glow.setVisible(!!lit)
      if (k === PC_FLASH_STATES.length - 1) done()
    })
  })
  return glow
}
