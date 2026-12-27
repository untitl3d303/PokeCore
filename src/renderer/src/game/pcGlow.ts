// PC de Sinnoh et de Johto : la carte est une image (rien à changer case par case), l'écran qui s'allume est un reflet
// posé sur l'ordinateur, au même rythme que sur GBA (shared/pcAnim). Place relevée à l'œil sur chaque ordinateur.
import Phaser from 'phaser'
import { PC_FLASH_STATES, PC_FLASH_TICKS } from '@shared/pcAnim'
import { getPlayRegion } from './neighbors'

/** Fait clignoter puis reste allumé ; `done` : fin du clignotement. Rend le reflet, à détruire à la fermeture. */
export function pcGlow(scene: Phaser.Scene, x: number, y: number, tickMs: number, done: () => void): Phaser.GameObjects.Rectangle {
  // HeartGold : le moniteur est posé plus haut que la case de l'ordinateur
  const johto = getPlayRegion() === 'johto'
  const glow = scene.add.rectangle(x * 16 + (johto ? 6 : 8), y * 16 + (johto ? -6 : 5), johto ? 12 : 10, 7, 0xbfefff).setBlendMode(Phaser.BlendModes.ADD).setDepth(101).setVisible(false)
  PC_FLASH_STATES.forEach((lit, k) => {
    scene.time.delayedCall((k + 1) * PC_FLASH_TICKS * tickMs, () => {
      if (glow.scene) glow.setVisible(!!lit)
      if (k === PC_FLASH_STATES.length - 1) done()
    })
  })
  return glow
}
