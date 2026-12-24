// Escalier mécanique de HeartGold : le héros avance dessus et monte ou descend avec les marches avant le
// changement d'étage. Le sens vient du modèle de l'escalier (DoorCell.rise, absent ailleurs).
import type { DoorCell } from '@shared/doorAnim'
import type Phaser from 'phaser'

const GLIDE_MS = 700
const ALONG = 24 // pixels parcourus vers l'avant
const HEIGHT = 16 // pixels montés ou descendus

export function rideEscalator(scene: Phaser.Scene, hero: Phaser.GameObjects.Sprite, cells: DoorCell[] | undefined, x: number, y: number, facing: string): Promise<void> {
  const rise = cells?.find((c) => c.x === x && c.y === y)?.rise
  if (!rise) return Promise.resolve()
  scene.tweens.add({ targets: hero, x: hero.x + (facing === 'left' ? -ALONG : ALONG), y: hero.y - rise * HEIGHT, duration: GLIDE_MS })
  return new Promise((done) => setTimeout(done, GLIDE_MS))
}
