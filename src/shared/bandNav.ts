// Curseur des bandes du combat (DS et Blanc 2) : il suit les boîtes telles qu'elles sont dessinées, bouton RETOUR compris.
import { actionBox, moveBox, PANEL } from './dsDock'
import type { Box } from './dsImg'
import { unysMoveBoxes } from './unysBattleDraw'

type Dir = 'up' | 'down' | 'left' | 'right'

/** Case voisine : dans la direction pressée et en face (les deux boîtes se recouvrent sur l'autre axe). Sinon on reste. */
export function nextBox(boxes: (Box | null)[], from: number, dir: Dir): number {
  const a = boxes[from]
  if (!a) return Math.max(0, boxes.findIndex(Boolean))
  const flat = dir === 'left' || dir === 'right'
  const sign = dir === 'left' || dir === 'up' ? -1 : 1
  let best = from
  let score = Infinity
  boxes.forEach((b, i) => {
    if (!b || i === from) return
    const dx = b.x + b.w / 2 - (a.x + a.w / 2)
    const dy = b.y + b.h / 2 - (a.y + a.h / 2)
    const along = sign * (flat ? dx : dy)
    const facing = flat ? b.y < a.y + a.h && a.y < b.y + b.h : b.x < a.x + a.w && a.x < b.x + b.w
    const n = along + 2 * Math.abs(flat ? dy : dx)
    if (along > 0 && facing && n < score) [best, score] = [i, n]
  })
  return best
}

/** Choix d'attaque DS : case du bouton RETOUR après les quatre attaques. */
export const DS_BACK = 4

export function dsBandBoxes(kind: 'actions' | 'moves', count: number): (Box | null)[] {
  if (kind === 'actions') return Array.from({ length: count }, (_, i) => actionBox(i))
  return [...[0, 1, 2, 3].map((i) => (i < count ? moveBox(i) : null)), PANEL.back]
}

/** Choix d'attaque de Blanc 2 : les attaques, les deux monstres en retrait (rotatif), puis RETOUR (case `entries`). */
export function unysBandMove(cursor: number, dir: Dir, moves: number, rotation: boolean): number {
  const { slots, reserve, back } = unysMoveBoxes(rotation)
  const boxes = [...slots.slice(0, moves), ...(rotation ? reserve : []), back]
  return nextBox(boxes, cursor, dir)
}

/** Rotatif en boîte de texte : attaques en 2x2, les deux boutons de rotation (cases `n` et `n + 1`) dans une colonne à droite. */
export function sideNav(cursor: number, dir: Dir, n: number): number {
  const cell = (x: number, y: number): Box => ({ x, y, w: 1, h: 1 })
  const moves = Array.from({ length: n }, (_, i) => cell(i % 2, i >> 1))
  return nextBox([...moves, cell(2, 0), cell(2, 1)], cursor, dir)
}
