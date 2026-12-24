import { DS_BOW } from '../../../shared/movement'

// Actions de mouvement DS (haut, bas, gauche, droite) -> octets compris par shared/movement (bas, haut, gauche, droite).
const DIR = [1, 0, 2, 3]
const IGNORE = 0x5a

// [première action DS d'un groupe de 4, premier octet du moteur]
const QUADS: [number, number][] = [
  [0, 0x00], // se tourner
  [4, 0x08], [8, 0x0c], [12, 0x10], [16, 0x1d], [20, 0x31], // marcher, du plus lent au plus rapide
  [24, 0x21], [28, 0x21], [32, 0x25], [36, 0x29], [40, 0x2d], // pas sur place
  [44, 0x52], [48, 0x52], // saut sur place
  [52, 0x42], [56, 0x14], // saut d'une case, de deux
  [76, 0x1d], [80, 0x1d], [84, 0x31], [88, 0x39], [96, 0x10]
]
// Actions seules
const ONE: Record<number, number[]> = {
  60: [0x18], 61: [0x19], 62: [0x1a], 63: [0x1b], 64: [0x1c], 65: [0x1c], 66: [0x1c, 0x1c], // attentes
  67: [0x60], 68: [0x61], // sortie et arrivée en tournoyant : disparaît / apparaît
  117: [0x43], 118: [0x42], 119: [0x44], 120: [0x45], // sauts du Monde Distorsion
  69: [0x60], 70: [0x61], 71: [0x4c], 72: [0x4d], 75: [0x62], 103: [0x65], // visible, verrou de direction, bulles
  100: [DS_BOW],
  92: [0x44], 93: [0x45], 94: [0x16], 95: [0x17]
}

function engineBytes(action: number): number[] {
  if (ONE[action]) return ONE[action]
  const q = QUADS.find(([first]) => action >= first && action < first + 4)
  return q ? [q[1] + DIR[action - q[0]]] : [IGNORE]
}

/** Liste (action, répétitions) -> octets du moteur, sans la fin. */
export function movementBytes(list: [number, number][]): number[] {
  return list.flatMap(([action, count]) => Array.from({ length: Math.min(count, 64) }, () => engineBytes(action)).flat())
}
