// Places des camps : repère des particules (24 pixels = 1 unité, 4096 = 1) et repère écran.
export const PIXEL = 172 // unités de virgule fixe par pixel

/** Point des particules (virgule fixe) -> pixel de l'écran DS, et l'inverse. */
export const toScreen = (x: number, y: number): { x: number; y: number } => ({ x: 128 + x / PIXEL, y: 96 - y / PIXEL })

/** Centre de la place d'une créature à l'écran (comme la console), par type : 0 joueur, 1 adversaire, 2-5 en double. */
const HOME: readonly [number, number][] = [[64, 112], [192, 50], [40, 112], [216, 50], [80, 120], [176, 42]]

/** Type de place d'un camp. */
export const battlerType = (b: number, doubles: boolean): number => (doubles ? b + 2 : b)
export const homeOf = (b: number, doubles: boolean): [number, number] => [...HOME[battlerType(b, doubles)]]

/** Usages des places (rang dans la table du jeu). */
export const POS = {
  normal: 0, beam1: 1, beam2: 2, beam3: 3, hypnosis: 4, triAttack: 5, hydroCannon: 6, hyperVoice: 7, grassWhistle: 8,
  dragonPulse: 9, lookAt: 10, hydroPump: 11
} as const

/** Point de la table : (type de place, usage, 0 perspective / 1 orthogonale). */
export function worldPos(table: Int32Array, type: number, use: number, proj = 1): [number, number, number] {
  const o = (type * 24 + use * 2 + proj) * 3
  return [table[o], table[o + 1], table[o + 2]]
}
