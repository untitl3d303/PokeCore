import type { Direction } from '@shared/maps'
import { getBindings, type Bindings } from './controls'

// Dans les menus, les flèches, WASD et Q marchent toujours, en plus des touches choisies dans les réglages.
// Z n'est « haut » que s'il est choisi pour ça (ZQSD, réglage AZERTY) ; sinon Z valide, comme le bouton A des émulateurs.
const FIXED: Record<number, Direction> = {
  38: 'up', 40: 'down', 37: 'left', 39: 'right', // flèches
  87: 'up', 65: 'left', 83: 'down', 68: 'right', // W A S D
  81: 'left' // Q (S et D sont communs)
}
const Z = 90

export function menuDirection(keyCode: number, bindings: Bindings = getBindings()): Direction | null {
  if (FIXED[keyCode]) return FIXED[keyCode]
  for (const d of ['up', 'down', 'left', 'right'] as const) if (bindings[d].code === keyCode) return d
  return null
}

// Valider : Entrée, Espace, la touche « Interagir » choisie, ou Z quand Z n'est pas une direction.
export function isConfirmKey(keyCode: number, bindings: Bindings = getBindings()): boolean {
  if (keyCode === 13 || keyCode === 32 || keyCode === bindings.interact.code) return true
  return keyCode === Z && menuDirection(Z, bindings) === null && bindings.back.code !== Z
}

// Déplace le curseur dans une grille de `cols` colonnes contenant `count` cases ; s'arrête sur les bords.
export function moveCursor(index: number, dir: Direction, count: number, cols: number): number {
  if (count <= 0) return 0
  let next = index
  if (dir === 'left') next = index % cols === 0 ? index : index - 1
  else if (dir === 'right') next = index % cols === cols - 1 || index + 1 >= count ? index : index + 1
  else if (dir === 'up') next = index - cols >= 0 ? index - cols : index
  else next = index + cols < count ? index + cols : index
  return next
}
