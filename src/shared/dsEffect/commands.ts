// Commandes des scripts d'animation de combat DS (attaques et effets généraux) : numéro -> nombre d'arguments.
// Chaque commande = numéro sur 2 octets puis ses arguments, 4 octets signés chacun.

/** Nombre d'arguments de chaque commande, par numéro (0 à 77). */
export const ARG_COUNT: readonly number[] = [
  5, 10, 6, 6, 2, 0, 1, 11, 15, 11, 10, 1, 11, 13, 11, 13, 10, 10, 7, 9, // 0-19
  6, 7, 6, 6, 6, 4, 2, 5, 2, 2, 7, 1, 5, 8, 2, 1, 1, 6, 6, 2, // 20-39
  1, 6, 5, 2, 7, 7, 7, 7, 2, 5, 1, 2, 9, 1, 8, 9, 1, 1, 1, 4, // 40-59
  4, 3, 1, 1, 2, 3, 0, 7, 1, 6, 3, 0, 1, 0, 1, 1, 1, 0 // 60-77
]

// Numéros utiles au lecteur ; les autres sont nommés par la machine qui les joue.
export const OP = {
  cameraPreset: 0,
  cameraMove: 1,
  cameraRotate: 2,
  cameraShake: 3,
  particleLoad: 6,
  emitterAdd: 7,
  wait: 56,
  waitFrames: 57,
  ifVarConst: 59,
  ifVarVar: 60,
  ifMonExists: 61,
  playSe: 52,
  call: 70,
  ret: 71,
  jump: 72,
  changeScript: 74,
  end: 77
} as const

/** Commandes de saut : position de l'argument « décalage » (compté depuis la fin de la commande). */
export const JUMP_ARG: Readonly<Record<number, number>> = { [OP.ifVarConst]: 3, [OP.ifVarVar]: 3, [OP.ifMonExists]: 2, [OP.jump]: 0 }

/** Après ces commandes, la suite n'est pas exécutée. */
export const STOPS: ReadonlySet<number> = new Set([OP.end, OP.ret, OP.jump, OP.changeScript])

/** Premier numéro d'effet général (les numéros en dessous sont des attaques). */
export const FIRST_EFFECT = 0x231
