// Actions de mouvement de 5e génération -> octets compris par shared/movement. Les actions vont par quatre
// (haut, bas, gauche, droite). Le terrain d'Unys tourne à 30 images/s et notre moteur à 60 : durées doublées.
import type { Gen5Move } from './gen5Scripts'

// direction DS (haut, bas, gauche, droite) -> rang dans le moteur (bas, haut, gauche, droite)
const DIR = [1, 0, 2, 3]
const IGNORE = 0x5a
const MAX_REPEAT = 64
const W16 = 0x1c // attente de 16 images moteur

// [première action du groupe de 4, octets du moteur pour « bas » ; le rang de la direction s'ajoute à chacun]
const QUADS: [number, number[]][] = [
  [0, [0x00]], // se tourner
  // marcher d'une case (durée d'origine en images à 30/s : 32, 16, 8, 4, 2)
  [4, [0x08]], [8, [0x08]], [12, [0x10]], [16, [0x1d]], [20, [0x31]],
  // pas sur place : 32, 16, 8, 4, 2
  [24, [0x21, 0x21]], [28, [0x21]], [32, [0x25]], [36, [0x29]], [40, [0x2d]],
  [44, [0x52]], [48, [0x52]], // saut sur place
  [52, [0x42]], [56, [0x14]], // saut d'une case, de deux
  [76, [0x10]], [80, [0x31]], [84, [0x31]], // marcher : 6, 3, 1
  [88, [0x39]], [96, [0x10]], // courir 4, marcher 7
  [117, [0x14, 0x42]], // saut de trois cases
  [155, [0x08]], // marche lente aux jambes rapides
  [163, [0x39]], [167, [0x0c]] // courir 6, marcher 12
]

// actions seules
const ONE: Record<number, number[]> = {
  60: [0x19], 61: [0x1a], 62: [0x1b], 63: [W16], 64: [W16, 0x1b, 0x1a, 0x19], 65: [W16, W16], 66: [W16, W16, W16, W16],
  68: [W16, W16, W16], // chute depuis le haut de l'écran : seule la durée est gardée
  69: [0x60], 70: [0x61], 71: [0x4c], 72: [0x4d], // caché, visible, verrou de direction
  75: [0x62], 103: [0x62], 153: [0x62], 189: [0x62], // « ! »
  92: [0x44], 93: [0x45], 94: [0x16, 0x44], 95: [0x17, 0x45], // sauts de côté d'une ou trois cases
  102: [0x21, 0x21, W16], 104: [0x21, 0x21, W16], // long pas sur place
  154: [W16], // petit sursaut
  159: [0x63], 160: [0x66], 190: [0x66], // « ? », note de musique (bulle « sourire » faute de mieux)
  161: [W16, W16], // « ... » : pas de bulle chez nous
  162: [W16], 171: [0x21]
}

/** Actions connues sans effet visible chez nous : animations de modèle, pause des jambes, décalages de dessin. */
export const UNYS_MOVES_IGNORED: ReadonlySet<number> = new Set([
  67, 73, 74, 100, 101, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 191, 192
])

function engineBytes(action: number): number[] | null {
  if (UNYS_MOVES_IGNORED.has(action)) return [IGNORE]
  if (ONE[action]) return ONE[action]
  const q = QUADS.find(([first]) => action >= first && action < first + 4)
  return q ? q[1].map((b) => b + DIR[action - q[0]]) : null
}

export const unysMoveKnown = (action: number): boolean => engineBytes(action) !== null

/** Liste (action, répétitions) -> octets du moteur, sans la fin. Action inconnue : sans effet. */
export function unysMovementBytes(list: Gen5Move[]): number[] {
  return list.flatMap(([action, count]) => {
    const bytes = engineBytes(action) ?? [IGNORE]
    return Array.from({ length: Math.min(count, MAX_REPEAT) }, () => bytes).flat()
  })
}
