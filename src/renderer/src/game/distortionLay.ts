// Monde Distorsion : un personnage couché sur un mur ou tête en bas au plafond.
import type Phaser from 'phaser'
import { liftOf, raise } from './liftSprite'

const TILE = 16

/** Tourné autour de ses pieds, un corps sortirait de sa case : on déplace le point d'appui pour le centrer dessus.
 *  `below` : hauteur du centre de la case au-dessus des pieds. */
export function lay(s: Phaser.GameObjects.Sprite, angle: number, below: number): void {
  s.setAngle(angle)
  if (!angle) return void raise(s, liftOf(s)) // le relief garde la main sur le sol
  const rad = (angle * Math.PI) / 180
  s.setOrigin(0.5 + (below * Math.sin(rad)) / (s.width || TILE), 0.5 + (below * Math.cos(rad)) / (s.height || TILE))
}
