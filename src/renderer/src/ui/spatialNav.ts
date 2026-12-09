import type { Direction } from '@shared/maps'
import { getBindings, type Bindings } from '../game/controls'
import { isConfirmKey, menuDirection } from '../game/menuNav'

// Navigation « spatiale » dans les menus du launcher : la flèche choisit le bouton le plus proche dans cette direction.
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export type NavAction = Direction | 'confirm' | 'back'

// Écart entre deux intervalles (0 s'ils se chevauchent).
const gap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, b0 - a1, a0 - b1)

// Index de la case à atteindre depuis `from` en allant vers `dir`, ou -1 s'il n'y a rien de ce côté.
export function pickSpatial(from: Box, boxes: Box[], dir: Direction): number {
  let best = -1
  let bestScore = Infinity
  const fcx = (from.left + from.right) / 2
  const fcy = (from.top + from.bottom) / 2
  boxes.forEach((b, i) => {
    let main: number
    let cross: number
    let centre: number
    if (dir === 'down' || dir === 'up') {
      const ok = dir === 'down' ? b.top >= from.top + 4 && b.bottom > from.bottom : b.bottom <= from.bottom - 4 && b.top < from.top
      if (!ok) return
      main = Math.max(0, dir === 'down' ? b.top - from.bottom : from.top - b.bottom)
      cross = gap(from.left, from.right, b.left, b.right)
      centre = Math.abs((b.left + b.right) / 2 - fcx)
    } else {
      const ok = dir === 'right' ? b.left >= from.left + 4 && b.right > from.right : b.right <= from.right - 4 && b.left < from.left
      if (!ok) return
      main = Math.max(0, dir === 'right' ? b.left - from.right : from.left - b.right)
      cross = gap(from.top, from.bottom, b.top, b.bottom)
      centre = Math.abs((b.top + b.bottom) / 2 - fcy)
    }
    // Rester sur la même ligne / colonne compte plus que la distance ; le centre départage.
    const score = main + cross * 3 + centre / 100
    if (score < bestScore) {
      bestScore = score
      best = i
    }
  })
  return best
}

// Touche -> action de menu. Retour : touche B choisie, X, Retour arrière, Échap.
export function navAction(e: { keyCode: number; key: string }, bindings: Bindings = getBindings()): NavAction | null {
  const k = e.key.toLowerCase()
  if (e.keyCode === bindings.back.code || k === 'x' || k === 'backspace' || k === 'escape') return 'back'
  const d = menuDirection(e.keyCode, bindings)
  if (d) return d
  if (isConfirmKey(e.keyCode, bindings)) return 'confirm'
  return null
}

// Champ qui utilise lui-même les flèches (texte, liste déroulante, curseur) : la navigation ne doit pas y voler les touches.
export function isTextField(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if ((el as HTMLElement).isContentEditable) return true
  if (tag !== 'INPUT') return false
  const type = ((el as HTMLInputElement).type || 'text').toLowerCase()
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'color'].includes(type)
}
