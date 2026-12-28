// Règles du son de Sinnoh (ROM Platine) : noms des séquences de l'archive son (lus dans la ROM, le numéro est
// retrouvé par le nom), correspondance avec les bruitages du jeu, combats, victoires et modes de cri.
// Les tables « classe de dresseur -> musique » et « combat -> musique » sont lues dans la ROM (gen4SoundTable).

/** Musiques à nom fixe. */
export const GEN4_BGM = {
  title: 'SEQ_TITLE01',
  titleIntro: 'SEQ_TITLE00',
  opening: 'SEQ_OPENING',
  ending: 'SEQ_BLD_ENDING',
  surf: 'SEQ_NAMINORI',
  bike: 'SEQ_BICYCLE',
  cyclingRoad: 'SEQ_PL_BICYCLE',
  radar: 'SEQ_KUSAGASA',
  evolution: 'SEQ_SHINKA'
} as const

/** Volume de la réverbération de la console : écran titre et générique seulement. */
export const GEN4_REVERB: Record<string, number> = { SEQ_TITLE00: 30, SEQ_TITLE01: 30, SEQ_BLD_ENDING: 15 }

export const GEN4_FANFARE = {
  heal: 'SEQ_ASA',
  levelUp: 'SEQ_FANFA1',
  evolved: 'SEQ_FANFA5',
  item: 'SEQ_FANFA4',
  badge: 'SEQ_BADGE'
} as const

/** Nuit = de 20 h à 4 h (la table des 24 heures de la ROM le confirme). */
export const isGen4Night = (hour: number): boolean => hour >= 20 || hour < 4

/** Rang de chaque combat dans la table des musiques de combat de la ROM. */
export const GEN4_ENCOUNTER = {
  leader: 0, // 8 rangs
  eliteFour: 8, // 4 rangs
  champion: 12,
  rival: 13,
  shaymin: 14,
  dialgaPalkia: 15,
  uxieAzelf: 16,
  mesprit: 17,
  arceus: 18,
  minorLegend: 19,
  cresselia: 20,
  kantoBirds: 21,
  giratina: 22,
  regiTrio: 23,
  grunt: 24,
  commander: 25,
  cyrus: 26,
  frontier: 27,
  link: 28,
  double: 29,
  doubleWild: 30,
  frontierBrain: 31,
  doubleLeader: 32,
  trainer: 33,
  wild: 34
} as const
export const GEN4_ENCOUNTER_COUNT = 35

/** Classes de dresseur (numéros de la ROM Platine, vérifiés sur les noms de classes). */
const LEADERS = [62, 74, 75, 76, 77, 78, 64, 79] // ordre des arènes dans la table de combat
const ELITE = [65, 66, 67, 68]
const CHAMPION = 69
const RIVAL = 63
const CYRUS = 86
const COMMANDERS = [72, 87, 88]
const GRUNTS = [73, 89]
const BRAINS = [97, 99, 100, 101, 102]

/** Rang dans la table de combat pour un dresseur. */
export function trainerEncounterRank(classe: number, double = false): number {
  const e = GEN4_ENCOUNTER
  if (GRUNTS.includes(classe)) return e.grunt
  if (COMMANDERS.includes(classe)) return e.commander
  if (classe === CYRUS) return e.cyrus
  if (double) return classe === LEADERS[7] ? e.doubleLeader : e.double
  if (LEADERS.includes(classe)) return e.leader + LEADERS.indexOf(classe)
  if (ELITE.includes(classe)) return e.eliteFour + ELITE.indexOf(classe)
  if (classe === CHAMPION) return e.champion
  if (classe === RIVAL) return e.rival
  return BRAINS.includes(classe) ? e.frontierBrain : e.trainer
}

/** Rang dans la table de combat pour un sauvage (numéro national) ; `palPark` : les oiseaux et golems y sont ordinaires. */
export function wildEncounterRank(species: number, double = false, palPark = false): number {
  const e = GEN4_ENCOUNTER
  const special: Partial<Record<number, number>> = {
    492: e.shaymin, 488: e.cresselia, 487: e.giratina, 486: e.minorLegend, 485: e.minorLegend, 491: e.minorLegend, 479: e.minorLegend,
    481: e.mesprit, 480: e.uxieAzelf, 482: e.uxieAzelf, 483: e.dialgaPalkia, 484: e.dialgaPalkia, 493: e.arceus,
    ...(palPark ? {} : { 377: e.regiTrio, 378: e.regiTrio, 379: e.regiTrio, 144: e.kantoBirds, 145: e.kantoBirds, 146: e.kantoBirds })
  }
  return special[species] ?? (double ? e.doubleWild : e.wild)
}

/** Musique de victoire contre un dresseur (sans classe : sauvage, y compris après une capture). */
export function victoryName(classe?: number): string {
  if (classe === undefined) return 'SEQ_WINPOKE'
  if (LEADERS.includes(classe)) return 'SEQ_WINTGYM'
  if (BRAINS.includes(classe)) return 'SEQ_PL_WINBRAIN'
  if (classe === CHAMPION) return 'SEQ_WINCHAMP'
  if (COMMANDERS.includes(classe) || GRUNTS.includes(classe)) return 'SEQ_WINGINGA'
  if (classe === CYRUS) return 'SEQ_WINAKAGI'
  if (ELITE.includes(classe)) return 'SEQ_WINTENNO'
  return 'SEQ_WINTRAIN'
}

/**
 * Bruitages : nom utilisé par le jeu -> séquence de Platine. Les clés reprennent celles de `SE` (audio),
 * des sons de Ball et du résumé d'équipe.
 */
export const GEN4_SE = {
  select: 'SEQ_SE_DP_SELECT',
  winOpen: 'SEQ_SE_DP_WIN_OPEN',
  pcOn: 'SEQ_SE_DP_PC_ON',
  pcOff: 'SEQ_SE_DP_PC_LOGOFF',
  save: 'SEQ_SE_DP_SAVE',
  wallHit: 'SEQ_SE_DP_WALL_HIT',
  door: 'SEQ_SE_DP_DOOR_OPEN',
  slidingDoor: 'SEQ_SE_DP_DOOR10',
  exit: 'SEQ_SE_DP_KAIDAN2',
  warpIn: 'SEQ_SE_DP_TELE',
  ledge: 'SEQ_SE_DP_DANSA',
  bikeHop: 'SEQ_SE_DP_DANSA4',
  fall: 'SEQ_SE_DP_SUTYA',
  notEffective: 'SEQ_SE_DP_KOUKA_L',
  effective: 'SEQ_SE_DP_KOUKA_M',
  superEffective: 'SEQ_SE_DP_KOUKA_H',
  faint: 'SEQ_SE_DP_POKE_DEAD3',
  flee: 'SEQ_SE_DP_NIGERU2',
  lowHp: 'SEQ_SE_DP_HINSI',
  exp: 'SEQ_SE_DP_EXP',
  expFull: 'SEQ_SE_DP_EXPMAX',
  shiny: 'SEQ_SE_DP_REAPOKE',
  eggHatch: 'SEQ_SE_DP_EGG01',
  ball: 'SEQ_SE_DP_BOWA',
  ballThrow: 'SEQ_SE_DP_NAGERU',
  ballAbsorb: 'SEQ_SE_DP_BOWA4',
  ballBounce0: 'SEQ_SE_DP_KON',
  ballBounce1: 'SEQ_SE_DP_KON2',
  ballBounce2: 'SEQ_SE_DP_KON3',
  ballBounce3: 'SEQ_SE_DP_KON4',
  ballShake: 'SEQ_SE_DP_BOWA',
  ballCaught: 'SEQ_SE_DP_GETTING',
  ballOpen: 'SEQ_SE_DP_BOWA2',
  trayEnter: 'SEQ_SE_DP_TB_START',
  trayBall: 'SEQ_SE_DP_TB_KON',
  trayEmpty: 'SEQ_SE_DP_TB_KARA'
} as const
export type Gen4SeName = keyof typeof GEN4_SE

export interface Gen4CryMode {
  semitones: number // décalage de hauteur
  frames?: number // durée tenue (images à 60/s), absente = cri entier
  reverse?: boolean // échantillon à l'envers
  speed?: number // vitesse de lecture (cri à l'envers)
  echo?: { semitones: number; volume: number; reverse?: boolean; speed?: number } // second son simultané ; volume = écart (0..127)
}

/** Modes de cri du lecteur de Platine (valeurs retrouvées dans le code de la ROM). */
export const GEN4_CRY_MODES = {
  normal: { semitones: 0 },
  half: { semitones: 0, frames: 20 },
  field: { semitones: 1, echo: { semitones: 0.3125, volume: -30 } },
  midMove: { semitones: 3, frames: 30, echo: { semitones: 0.25, volume: -30 } },
  hyperVoice1: { semitones: 0, frames: 15, reverse: true, speed: 1.046875, echo: { semitones: -1, volume: -30, reverse: true, speed: 1.046875 } },
  faint: { semitones: -3.5 },
  hyperVoice2: { semitones: 0.6875, echo: { semitones: -1, volume: -30 } },
  howl1: { semitones: -2, frames: 11 },
  howl2: { semitones: 0.9375, frames: 60 },
  uproar1: { semitones: 0, frames: 13, reverse: true, speed: 0.8125 },
  uproar2: { semitones: -0.6875, frames: 100 },
  pinch: { semitones: -1.5 },
  pinchHalf: { semitones: -1.5, frames: 20 }
} satisfies Record<string, Gen4CryMode>

/** Modes de cri dans l'ordre des numéros du jeu (0 = normal, 5 = K.O...). */
export const GEN4_CRY_BY_MODE: readonly (keyof typeof GEN4_CRY_MODES)[] = [
  'normal', 'half', 'normal', 'midMove', 'hyperVoice1', 'faint', 'hyperVoice2', 'howl1', 'howl2', 'uproar1', 'uproar2', 'pinchHalf', 'pinch'
]

/**
 * Numéros de son que le jeu demande (ceux de la table des chansons GBA) -> son de Platine.
 * Chaîne vide : Platine ne joue rien à cet endroit (le jingle de capture est dans la musique de victoire).
 */
export const GEN4_ALIAS: Readonly<Record<number, string>> = {
  3: GEN4_SE.pcOff, 4: GEN4_SE.pcOn, 5: GEN4_SE.select, 6: GEN4_SE.winOpen, 7: GEN4_SE.wallHit, 9: GEN4_SE.exit, 10: GEN4_SE.ledge,
  12: GEN4_SE.notEffective, 13: GEN4_SE.effective, 14: GEN4_SE.superEffective, 15: GEN4_SE.ballOpen, 16: GEN4_SE.faint, 17: GEN4_SE.flee,
  18: GEN4_SE.slidingDoor, 23: GEN4_SE.ball, 33: GEN4_SE.exp, 34: GEN4_SE.bikeHop, 37: GEN4_SE.fall, 45: GEN4_SE.warpIn,
  49: GEN4_SE.ballBounce0, 50: GEN4_SE.ballBounce1, 51: GEN4_SE.ballBounce2, 52: GEN4_SE.ballBounce3, 53: GEN4_SE.ballAbsorb, 54: GEN4_SE.ballThrow,
  106: GEN4_SE.eggHatch, 107: GEN4_SE.trayEnter, 108: GEN4_SE.trayBall, 109: GEN4_SE.trayEmpty, 241: GEN4_SE.door, 247: GEN4_SE.ballCaught,
  256: GEN4_FANFARE.heal, 257: GEN4_FANFARE.levelUp, 259: GEN4_FANFARE.evolved, 263: GEN4_BGM.evolution, 264: GEN4_BGM.evolution, 319: '',
  // scène d'évolution (numéros libres de la table des chansons GBA)
  900: 'SEQ_SE_DP_W025', 901: 'SEQ_SE_DP_W060C', 902: 'SEQ_SE_DP_W062', 903: 'SEQ_SE_DP_W080', 904: 'SEQ_SE_DP_KON', 905: 'SEQ_FANFA1',
  // vélo : braquets, glissade dans la boue
  906: 'SEQ_SE_DP_GEAR', 907: 'SEQ_SE_DP_GEAR2', 908: 'SEQ_SE_DP_SUNA',
  // montre : touche, refus, pièce lancée, pièce retombée, sonnerie du minuteur
  909: 'SEQ_SE_DP_POKETCH_003', 910: 'SEQ_SE_DP_BEEP', 911: 'SEQ_SE_DP_DENSI09', 912: 'SEQ_SE_DP_DENSI10', 913: 'SEQ_SE_DP_DENSI11'
}

/** Numéros spéciaux passés par le chemin des sons : cri, musique imposée par un script, musique de rencontre. */
export const GEN4_CRY_ID = 0x10000 // + numéro national
export const GEN4_SPECIAL_ID = 0x20000 // + numéro de séquence (0 : fin de la musique imposée)
export const GEN4_EYES_ID = 0x30000 // + dresseur du moteur
/** Au-dessous : numéro de chanson GBA ; au-dessus : séquence de l'archive son de Platine. */
export const GEN4_FIRST_SEQ = 1000

export interface PlatinePcm {
  left: Int16Array
  right: Int16Array
  rate: number
  loopStart: number // en échantillons ; -1 sans boucle
  loopEnd: number
}

/** Réponse à « battle » : numéros des musiques. */
export interface BattleSongs {
  battle: number
  victory: number
  pinch?: number
  head?: PlatinePcm | null
}

export type PlatineRequest =
  | { op: 'info' }
  | { op: 'sound'; id: number; loop?: boolean; head?: boolean } // loop : bruit continu, avec ses points de boucle ; head : début seulement
  | { op: 'map'; group: number; index: number; surf: boolean; bike: boolean; special: number }
  | { op: 'battle'; trainer?: number; species?: number; start?: boolean } // start : le combat commence, joindre le début de sa musique
  | { op: 'encounter'; trainer: number }
  | { op: 'cry'; num: number }

// Zones (numéros de la ROM) dont la musique dépend de l'histoire : [zones, drapeau, jour, nuit]
const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const HQ = [...range(305, 310), 494, 497]
const STORY: [number[], number, string, string?][] = [
  [[314], 0x984, 'SEQ_D_LAKE'],
  [[316], 0x984, 'SEQ_D_RYAYHY'],
  [[312], 0x98e, 'SEQ_D_LAKE'],
  [[318], 0x98f, 'SEQ_D_LAKE'],
  [[251], 0x995, 'SEQ_D_SAFARI'],
  [[422], 0x993, 'SEQ_OPENING2'],
  [HQ, 0x985, 'SEQ_CITY07_D', 'SEQ_CITY07_N'],
  [[305], 0x986, 'SEQ_D_AGITO'],
  [range(72, 75), 0x987, 'SEQ_CITY04_D', 'SEQ_CITY04_N'],
  [[201], 0x988, 'SEQ_ROAD_C_D', 'SEQ_ROAD_C_N'],
  [[256], 0x989, 'SEQ_TOWN03_D', 'SEQ_TOWN03_N'],
  [[399], 0x98a, 'SEQ_TOWN03_D', 'SEQ_TOWN03_N'],
  [[185], 0x98b, 'SEQ_SILENCE_FIELD']
]
export const GEN4_CYCLING_ROAD_ZONE = 350
/** Monde Distorsion : on y surfe sans changer de musique. */
export const isGen4Distortion = (zone: number): boolean => zone >= 573 && zone <= 583

/** Musique imposée par l'histoire sur cette zone, sinon null. `has` reçoit le numéro de drapeau de Platine. */
export function gen4StoryMusic(zone: number, has: (flag: number) => boolean, night: boolean): string | null {
  const hit = STORY.find(([zones, flag]) => zones.includes(zone) && has(flag))
  return hit ? ((night && hit[3]) || hit[2]) : null
}
