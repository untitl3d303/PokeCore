// Scène de Rayquaza (Script_DoRayquazaScene) en version simple : orage plein écran, éclairs, puis Rayquaza (image de carte
// de la ROM) qui descend du ciel ; sans lui (premier passage, duel seul) : l'orage et la secousse seulement.
// L'écran est noir (fondu du script) : on le rend le temps de la scène, puis on le remet noir pour la suite du script.
import Phaser from 'phaser'

const RAYQUAZA_GFX = 207 // numero d'image de carte de Rayquaza (constante du jeu, meme dans les deux ROM d'Emeraude)

export function playRayquazaScene(scene: Phaser.Scene, withRayquaza: boolean, shake: (ms: number, intensity: number) => Promise<void>): Promise<void> {
  return new Promise((resolve) => {
    const cam = scene.cameras.main
    cam.resetFX()
    const w = cam.width
    const h = cam.height
    const made: Phaser.GameObjects.GameObject[] = []
    const rect = (c: number, a: number): Phaser.GameObjects.Rectangle => {
      const r = scene.add.rectangle(0, 0, w, h, c, a).setOrigin(0).setScrollFactor(0).setDepth(9000)
      made.push(r)
      return r
    }
    rect(0x0b1020, 0.92)
    const flash = rect(0xffffff, 0)
    const finish = (): void => {
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        for (const o of made) o.destroy()
        resolve()
      })
      cam.fadeOut(350, 0, 0, 0)
    }
    // éclairs : trois flashs
    for (const [at, a] of [[200, 0.8], [900, 0.6], [1700, 0.9]] as const) scene.time.delayedCall(at, () => scene.tweens.add({ targets: flash, alpha: a, duration: 60, yoyo: true }))
    void shake(withRayquaza ? 2400 : 1800, 0.006)
    const key = `spr-${RAYQUAZA_GFX}`
    if (withRayquaza && scene.textures.exists(key)) {
      const ray = scene.add.sprite(w / 2, -80, key, 0).setScrollFactor(0).setDepth(9001).setScale(2.5)
      made.push(ray)
      scene.tweens.add({ targets: ray, y: h * 0.55, duration: 1600, ease: 'Sine.easeOut', delay: 500, onComplete: () => scene.time.delayedCall(700, finish) })
    } else scene.time.delayedCall(withRayquaza ? 2000 : 1800, finish)
  })
}
