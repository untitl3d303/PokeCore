// Affiche un personnage plus haut de `lift` pixels sans toucher à sa position : seule son origine bouge
// (un changement d'image ou de planche la garde).
import type Phaser from 'phaser'

export function raise(sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Text, lift: number): void {
  sprite.setData('lift', lift)
  const [dx, dy] = nudgeOf(sprite)
  if (sprite.height > 0) sprite.setOrigin(0.5 - dx / sprite.width, 1 + (lift - dy) / sprite.height)
}

/** Décale l'image seule de (dx, dy) pixels : ni la position ni la caméra ne bougent (héros qui pêche). */
export function nudge(sprite: Phaser.GameObjects.Sprite, dx: number, dy: number): void {
  sprite.setData('nudge', [dx, dy])
  raise(sprite, liftOf(sprite))
}

export function nudgeOf(sprite: { getData?: (key: string) => unknown }): [number, number] {
  return (sprite.getData?.('nudge') as [number, number]) || [0, 0]
}

export function liftOf(sprite: { getData?: (key: string) => unknown }): number {
  return (sprite.getData?.('lift') as number) || 0
}
