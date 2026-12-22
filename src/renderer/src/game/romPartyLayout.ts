import type { Direction } from '@shared/maps'

// Places des cases de l'écran Équipe (pixels console) : une grande case à gauche, ou deux en combat double.
export interface PartySlot {
  big: boolean
  x: number
  y: number
}
export const CANCEL = 6
export const WIDE_W = 144 // largeur d'une petite case sur la console
const EXTRA_MAX = 80

// Fenêtre plus large que la console : la colonne de gauche part à gauche, les petites cases s'allongent jusqu'à droite.
// extra = pixels gagnés en largeur, left / right = décalage des éléments accrochés à gauche / à droite.
export function partySpread(left: number, right: number): { extra: number; left: number; right: number } {
  const extra = Math.max(0, Math.min(EXTRA_MAX, 2 * Math.min(left, right) - 16))
  return { extra, left: 0 - extra / 2, right: extra / 2 }
}

export function partySlots(doubles: boolean): PartySlot[] {
  const left = doubles ? [8, 64] : [24]
  const right = doubles ? [8, 40, 72, 104] : [8, 32, 56, 80, 104]
  return [...left.map((y) => ({ big: true, x: 8, y })), ...right.map((y) => ({ big: false, x: 96, y }))]
}

// Curseur : haut / bas suivent l'ordre des cases puis RETOUR (en boucle), gauche / droite changent de colonne.
export function movePartyCursor(cur: number, dir: Direction, count: number, doubles: boolean, cancel: boolean): number {
  const order = [...Array(count).keys(), ...(cancel ? [CANCEL] : [])]
  const at = Math.max(0, order.indexOf(cur))
  const lefts = doubles ? 2 : 1
  if (dir === 'down') return order[(at + 1) % order.length]
  if (dir === 'up') return order[(at + order.length - 1) % order.length]
  if (dir === 'left') return cur === CANCEL || cur < lefts ? cur : doubles && cur > 3 ? 1 : 0
  if (cur >= lefts || count <= lefts) return cur
  return Math.min(count - 1, doubles && cur === 1 ? 4 : lefts)
}
