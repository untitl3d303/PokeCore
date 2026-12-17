import type { Direction } from '@shared/maps'
import { getBindings, type Bindings } from './controls'

// Dans les menus, les flèches, WASD et ZQSD marchent toujours, en plus des touches choisies dans les réglages.
// Seule exception : Z garde son rôle s'il est choisi pour Interagir ou Retour.
const FIXED: Record<number, Direction> = {
  38: 'up', 40: 'down', 37: 'left', 39: 'right', // flèches
  87: 'up', 65: 'left', 83: 'down', 68: 'right', // W A S D
  81: 'left' // Q (S et D sont communs)
}
const Z = 90

export function menuDirection(keyCode: number, bindings: Bindings = getBindings()): Direction | null {
  if (FIXED[keyCode]) return FIXED[keyCode]
  for (const d of ['up', 'down', 'left', 'right'] as const) if (bindings[d].code === keyCode) return d
  if (keyCode === Z && bindings.interact.code !== Z && bindings.back.code !== Z) return 'up'
  return null
}

// Valider : Entrée, Espace ou la touche « Interagir » choisie.
export function isConfirmKey(keyCode: number, bindings: Bindings = getBindings()): boolean {
  return keyCode === 13 || keyCode === 32 || keyCode === bindings.interact.code
}

// Fenêtre OUI / NON (l'un sous l'autre) : haut ou gauche = OUI (0), bas ou droite = NON (1), sans faire le tour.
export function yesNoCursor(dir: Direction): 0 | 1 {
  return dir === 'up' || dir === 'left' ? 0 : 1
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
