// Numéros d'emplacement des mouvements de combat. Établis en regardant des espèces très différentes (Dracaufeu,
// Pikachu, Lucario, Léviator, Ronflex, Oratoria...) et les pistes que chacun anime ; « supposé » = lu sur l'image
// seulement, sans preuve dans le programme du jeu.
import type { Motion } from './types'

export const SLOT = {
  idle: 0,
  /** seconde attente, non bouclée : réaction ou cri (supposé) */
  idleAlt: 1,
  /** pose tenue en trois temps : début, boucle, fin (usage supposé) */
  holdStart: 3,
  holdLoop: 4,
  holdEnd: 5,
  /** bref mouvement de tout le corps (usage inconnu) */
  hop: 6,
  /** présent sur les Méga et Ultra seulement : apparition (supposé) */
  megaAppear: 7,
  physical: 8,
  physicalAlt: 9,
  special: 12,
  specialAlt: 13,
  damage: 16,
  faint: 17,
  /** calques à jouer par-dessus un autre : yeux (20 = œil gauche seul), bouche */
  eyes: 19,
  leftEye: 20,
  mouth: 22,
  /** boucle des matières de flamme (Dracaufeu) */
  flame: 25
} as const

export type Action = 'idle' | 'entry' | 'physical' | 'special' | 'damage' | 'faint'

const CHOICES: Record<Action, number[]> = {
  idle: [SLOT.idle],
  entry: [SLOT.megaAppear, SLOT.idleAlt],
  physical: [SLOT.physical, SLOT.physicalAlt, SLOT.special],
  special: [SLOT.special, SLOT.specialAlt, SLOT.physical],
  damage: [SLOT.damage],
  // certaines espèces simples (Porygon, Zarbi...) n’ont pas de mouvement de K.O. : on reprend les dégâts (supposé)
  faint: [SLOT.faint, SLOT.damage]
}

/** le mouvement d'une action, avec repli ; null si le modèle n'en a aucun */
export function motionFor(motions: (Motion | null)[], action: Action): Motion | null {
  for (const slot of CHOICES[action]) if (motions[slot]) return motions[slot]
  return action === 'idle' ? null : (motions[SLOT.idle] ?? null)
}
