import { DS_BOW, dsTimed } from '../../../shared/movement'

// Actions de mouvement DS (haut, bas, gauche, droite) -> octets compris par shared/movement (bas, haut, gauche, droite).
const DIR = [1, 0, 2, 3]
const IGNORE = 0x5a

// [première action DS d'un groupe de 4, premier octet du moteur, durée en tours de la console (30 par seconde)]
const QUADS: [number, number, number][] = [
  [0, 0x00, 0], // se tourner
  [4, 0x08, 32], [8, 0x0c, 16], [12, 0x10, 8], [16, 0x1d, 4], [20, 0x31, 2], // marcher, du plus lent au plus rapide
  [24, 0x21, 32], [28, 0x21, 16], [32, 0x25, 8], [36, 0x29, 4], [40, 0x2d, 2], // pas sur place
  [44, 0x52, 16], [48, 0x52, 8], // saut sur place
  [52, 0x42, 8], [56, 0x14, 16], // saut d'une case, de deux
  [76, 0x1d, 6], [80, 0x1d, 3], [84, 0x31, 1], [88, 0x39, 4], [96, 0x10, 7]
]
// Actions seules
const wait = (ticks: number): number[] => [dsTimed(0x1c, ticks * 2)]
const leap = (byte: number, ticks: number, tiles: number): number[] => [dsTimed(byte, ticks * 2, tiles)]
const ONE: Record<number, number[]> = {
  60: wait(1), 61: wait(2), 62: wait(4), 63: wait(8), 64: wait(15), 65: wait(16), 66: wait(32),
  67: [0x60], 68: [0x61], // sortie et arrivée en tournoyant : disparaît / apparaît
  117: leap(0x43, 24, 3), 118: leap(0x42, 24, 3), 119: leap(0x44, 24, 3), 120: leap(0x45, 24, 3), // sauts du Monde Distorsion
  69: [0x60], 70: [0x61], 71: [0x4c], 72: [0x4d], 75: [0x62], 103: [0x65], // visible, verrou de direction, bulles
  100: [DS_BOW],
  92: leap(0x44, 16, 1), 93: leap(0x45, 16, 1), 94: leap(0x16, 12, 3), 95: leap(0x17, 12, 3)
}

function engineBytes(action: number): number[] {
  if (ONE[action]) return ONE[action]
  const q = QUADS.find(([first]) => action >= first && action < first + 4)
  if (!q) return [IGNORE]
  const byte = q[1] + DIR[action - q[0]]
  return [q[2] ? dsTimed(byte, q[2] * 2) : byte]
}

/** Liste (action, répétitions) -> octets du moteur, sans la fin. */
export function movementBytes(list: [number, number][]): number[] {
  return list.flatMap(([action, count]) => Array.from({ length: Math.min(count, 64) }, () => engineBytes(action)).flat())
}
