// Sens des commandes. Établi en comparant des attaques connues (Charge, Griffe, Flammèche, Pistolet à O, Tonnerre,
// Lance-Flammes) et des statistiques sur les 1237 séquences : voir docs/n3ds-attaques.md (prouvé / supposé).
export const CMD = {
  monShift: 0x1,
  monMove: 0x2,
  monReturn: 0x3,
  monReset: 0x4,
  monScale: 0x5,
  monRotate: 0x6,
  monVisible: 0xa,
  monMotionSlot: 0xe,
  monAttack: 0x12,
  monSpeed: 0x13,
  monForm: 0x15,
  monTint: 0x16,
  monShake: 0x1a,
  camera: 0x22,
  cameraReset: 0x24,
  screenShake: 0x28,
  particle: 0x32,
  particleStop: 0x33,
  particlePosition: 0x36,
  particleScale: 0x39,
  attachBone: 0x3d,
  follow: 0x3e,
  model: 0x45,
  modelPosition: 0x49,
  modelScale: 0x4b,
  modelRotate: 0x4c,
  modelMotion: 0x58,
  cloud: 0x85,
  cloudPosition: 0x88,
  soundTimed: 0x60,
  sound: 0x68,
  soundVolume: 0x61,
  soundStop: 0x69,
  hit: 0x78,
  hitMark: 0x74,
  backdrop: 0x7b
} as const

/** commandes dont le lecteur tire quelque chose à montrer ou à faire entendre */
export const APPLIED: ReadonlySet<number> = new Set(Object.values(CMD))

/**
 * Commandes sans rien à montrer : repère vide (0xbf), réglages du son après une lecture non joués (0x6b, 0x6d,
 * 0x6e, 0x6f), valeur identique dans toutes les attaques (0x67), début et fin de séquence (0x75, 0x9c). Supposé.
 */
export const IDLE: ReadonlySet<number> = new Set([0xbf, 0x67, 0x6b, 0x6d, 0x6e, 0x6f, 0x75, 0x9c])

/**
 * Genre d'attaque donné par la commande 0x12, déduit des attaques qui l'emploient : 30 tranche ou bras, 31 général,
 * 32 charge, 33 poing ou griffe, 34 pied, 35 queue, 36 morsure, 37 bec ou corne, 38 rayon, 39 voix, 40 poudre,
 * 41 projectile par la bouche, 42 protection.
 */
export const PHYSICAL_MOTIONS: ReadonlySet<number> = new Set([13, 30, 32, 33, 34, 35, 36, 37])

/**
 * Capacités Z : le numéro d'attaque n'a qu'une séquence vide, la vraie est plus loin. Les 18 par type (622 à 657,
 * physique et spéciale) sont en 948 à 965, dans le même ordre ; les exclusives sont reconnues par leurs noms (supposé).
 */
export function zSequence(move: number): number {
  if (move >= 622 && move <= 657) return Z_MOVE_FIRST + ((move - 622) >> 1)
  const exclusive: Record<number, number> = { 658: 967, 695: 975, 696: 977, 697: 979, 701: 971, 702: 969, 703: 973 }
  return exclusive[move] ?? move
}

/** séquences hors attaques, reconnues par les noms de leurs ressources */
export const COMMON_EFFECTS = {
  levelUp: 802,
  shinyStar: 803,
  heal: 852,
  sleep: 843,
  poison: 844,
  burn: 845,
  freeze: 846,
  paralysis: 847,
  confusion: 848,
  attract: 849,
  statUp: 850,
  statDown: 851,
  landing: 853,
  landingHeavy: 854,
  formChange: 826,
  ballCapture: 828,
  faint: 1012,
  ballOut: 1016,
  ballOutTrainer: 1017
} as const

/** capacités Z : pose de puissance (18 types), puis les 18 attaques par type ; la suite jusqu'à 1011 : Z exclusives */
export const Z_POWER_FIRST = 929
export const Z_MOVE_FIRST = 948

/** Méga-Évolution : une séquence par forme Méga, dans l'ordre du {#Dex} (X avant Y) */
export const MEGA_FIRST = 1168
export const MEGA_COUNT = 48
