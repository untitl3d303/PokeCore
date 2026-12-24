// Boutons de HeartGold réduits à la taille de la bande : ils sont construits autrement que ceux de Platine
// (contour, filet clair, liseré de couleur, puis corps clair), il leur faut leurs propres rangées et colonnes.
// On les reconnaît à leur forme, sur l'image détourée lue dans la ROM.
import type { Img } from './dsImg'

export interface ButtonCut { left: number[]; middle: number; rows: number[] }

const many = (n: number, count: number): number[] => Array<number>(count).fill(n)

/** HeartGold : un filet clair suit le contour (chez Platine, un second trait noir). */
export function isJohtoButton(trimmed: Img): boolean {
  const o = ((trimmed.height >> 1) * trimmed.width + 2) * 4
  return trimmed.rgba[o] + trimmed.rgba[o + 1] + trimmed.rgba[o + 2] > 600
}

export const JOHTO_MOVE: ButtonCut = { left: [0, 2, 3, 4, 10, 11], middle: 38, rows: [0, 2, 3, 4, 5, ...many(14, 8), ...many(40, 4), 48, 49, 51, 52] }
export const JOHTO_EMPTY: ButtonCut = { left: [0, 2, 3, 4, 4, 4], middle: 38, rows: [0, 2, 3, ...many(8, 15), 50, 51, 52] }
export const JOHTO_BACK: ButtonCut = { left: [0, 1, 2, 3, 4, 10], middle: 40, rows: [0, 2, 3, ...many(12, 8), ...many(32, 3), 43, 45] }
