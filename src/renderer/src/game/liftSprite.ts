// Affiche un personnage plus haut de `lift` pixels sans toucher à sa position : seule son origine bouge
// (un changement d'image ou de planche la garde).
import type Phaser from 'phaser'

export function raise(sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Text, lift: number): void {
  sprite.setData('lift', lift)
  if (sprite.height > 0) sprite.setOrigin(0.5, 1 + lift / sprite.height)
}

export function liftOf(sprite: { getData?: (key: string) => unknown }): number {
  return (sprite.getData?.('lift') as number) || 0
}
