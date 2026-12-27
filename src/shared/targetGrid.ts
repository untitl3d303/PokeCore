// Choix de la cible : les cases rangées comme les monstres à l'écran (en face au-dessus, les siens en dessous).
import type { TargetPrompt } from './battle'

type Dir = 'up' | 'down' | 'left' | 'right'

export interface TargetGrid {
  columns: number
  cells: (number | null)[] // numéro dans prompt.options, null = case vide
}

export function targetGrid(prompt: TargetPrompt): TargetGrid {
  // en face, la place 0 est à droite (à trois : de droite à gauche) ; chez nous, à gauche
  const foes = prompt.three ? [2, 1, 0] : [1, 0]
  const allies = prompt.three ? [0, 1, 2] : [0, 1]
  const find = (side: 0 | 1, slot: number): number | null => {
    const i = prompt.options.findIndex((o) => o.side === side && o.slot === slot)
    return i < 0 ? null : i
  }
  const rows = [foes.map((s) => find(1, s)), allies.map((s) => find(0, s))].filter((row) => row.some((c) => c !== null))
  return { columns: foes.length, cells: rows.flat() }
}

/** Curseur : une case de la grille, ou `cells.length` pour le bouton Retour (sous la grille). */
export function targetMove({ columns, cells }: TargetGrid, at: number, dir: Dir): number {
  const back = cells.length
  const rows = back / columns
  const row = at >= back ? rows : Math.floor(at / columns)
  const filled = (r: number): number[] => cells.map((c, i) => (c !== null && Math.floor(i / columns) === r ? i : -1)).filter((i) => i >= 0)
  if (dir === 'left' || dir === 'right') {
    if (at >= back) return at
    const line = filled(row)
    return line[line.indexOf(at) + (dir === 'left' ? -1 : 1)] ?? at
  }
  const to = row + (dir === 'up' ? -1 : 1)
  if (to < 0 || to > rows) return at
  if (to === rows) return back
  const col = at >= back ? 0 : at % columns
  return filled(to).sort((a, b) => Math.abs((a % columns) - col) - Math.abs((b % columns) - col))[0] ?? at
}

/** Case de départ : le premier adversaire. */
export const targetStart = ({ cells }: TargetGrid): number => Math.max(0, cells.findIndex((c) => c !== null))
