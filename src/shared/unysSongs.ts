// Noms des séquences de Blanc 2 (archive son de la ROM du joueur : le numéro est retrouvé par le nom) et
// correspondance avec les numéros de son que le jeu demande. unysSound.test.ts vérifie chaque nom sur la ROM.
import { GEN4_ALIAS, GEN4_BGM, GEN4_FANFARE, GEN4_SE, type Gen4SeName } from './gen4Songs'

/** Bit de l'en-tête de zone : le vélo et le surf y ont leur propre musique. */
export const UNYS_CYCLE_SURF_BGM = 0x4000

export const UNYS_BGM = {
  surf: 'SEQ_BGM_NAMINORI',
  bike: 'SEQ_BGM_BICYCLE',
  evolution: 'SEQ_BGM_SHINKA', // court appel du début
  evolving: 'SEQ_BGM_KOUKAN' // musique en boucle pendant la scène
} as const

/** Combats ordinaires ; Champions, rival, légendaires... : à venir (U8). */
export const UNYS_BATTLE = {
  wild: 'SEQ_BGM_VS_NORAPOKE',
  trainer: 'SEQ_BGM_VS_TRAINER',
  eyes: 'SEQ_BGM_EYE_01',
  pinch: 'SEQ_BGM_BATTLEPINCH', // PV bas
  wildWin: 'SEQ_BGM_WIN1', // aussi après une capture
  trainerWin: 'SEQ_BGM_WIN2'
} as const

/** Combat contre une classe à part, dans l'ordre des rangs de la table des classes (gen5ClassMusic). */
export const UNYS_SPECIAL_BATTLE: readonly string[] = [
  'GYMLEADER', 'SHITENNO', 'SHIRONA', 'HUE', 'TRAINER', 'ACHROMA', 'SWAN_N', 'NEO_PLASMA', 'IRIS', 'NEW_G_CIS', 'ELITE_PLASMA', 'BANJIROU', 'ACHROMA', 'RIVAL'
].map((n) => `SEQ_BGM_VS_${n}`)

/** Musique de victoire des classes à part, par rang (les autres : `trainerWin`). Correspondance lue dans la référence. */
export const UNYS_SPECIAL_WIN: Readonly<Record<number, string>> = {
  0: 'SEQ_BGM_WIN3', 1: 'SEQ_BGM_WIN3', // Champions, Conseil
  5: 'SEQ_BGM_WIN4', 9: 'SEQ_BGM_WIN4',
  8: 'SEQ_BGM_WIN5', 14: 'SEQ_BGM_WIN5',
  7: 'SEQ_BGM_WIN6', 10: 'SEQ_BGM_WIN6' // Plasma
}

export const UNYS_FANFARE = {
  heal: 'SEQ_ME_ASA',
  levelUp: 'SEQ_ME_LVUP',
  evolved: 'SEQ_ME_SHINKAOME',
  item: 'SEQ_ME_ITEM',
  badge: 'SEQ_ME_BADGE'
} as const

/** Bruitages, sous les noms du jeu (mêmes clés que GEN4_SE). */
export const UNYS_SE: Readonly<Record<Gen4SeName, string>> = {
  select: 'SEQ_SE_SELECT1',
  winOpen: 'SEQ_SE_OPEN1',
  pcOn: 'SEQ_SE_PC_ON',
  pcOff: 'SEQ_SE_PC_LOGOFF',
  save: 'SEQ_SE_SAVE',
  wallHit: 'SEQ_SE_WALL_HIT',
  door: 'SEQ_SE_FLD_20', // ouverture d'une porte battante
  slidingDoor: 'SEQ_SE_FLD_22', // porte coulissante
  exit: 'SEQ_SE_KAIDAN',
  warpIn: 'SEQ_SE_FLD_86', // téléportation
  ledge: 'SEQ_SE_DANSA',
  bikeHop: 'SEQ_SE_DANSA',
  fall: 'SEQ_SE_FLD_16',
  notEffective: 'SEQ_SE_KOUKA_L',
  effective: 'SEQ_SE_KOUKA_M',
  superEffective: 'SEQ_SE_KOUKA_H',
  faint: 'SEQ_SE_DEAD',
  flee: 'SEQ_SE_NIGERU',
  lowHp: 'SEQ_SE_HINSHI',
  exp: 'SEQ_SE_EXP',
  expFull: 'SEQ_SE_EXPMAX',
  shiny: 'SEQ_SE_BE_SE_11', // étincelles d'un chromatique
  eggHatch: 'SEQ_SE_EDEMO_05',
  ball: 'SEQ_SE_BOWA1',
  ballThrow: 'SEQ_SE_NAGERU',
  ballAbsorb: 'SEQ_SE_BOWA2',
  ballBounce0: 'SEQ_SE_KON', // Blanc 2 n'a qu'un son de rebond
  ballBounce1: 'SEQ_SE_KON',
  ballBounce2: 'SEQ_SE_KON',
  ballBounce3: 'SEQ_SE_KON',
  ballShake: 'SEQ_SE_BOWA1',
  ballCaught: 'SEQ_SE_GETTING',
  ballOpen: 'SEQ_SE_BOWA2',
  trayEnter: 'SEQ_SE_TB_START',
  trayBall: 'SEQ_SE_TB_KON',
  trayEmpty: 'SEQ_SE_TB_KARA'
}

const pairs = <K extends string>(from: Readonly<Record<K, string>>, to: Readonly<Record<K, string>>): [string, string][] =>
  (Object.keys(from) as K[]).map((k) => [from[k], to[k]])

/** Nom de Platine -> nom de Blanc 2. */
const RENAMED: Readonly<Record<string, string>> = Object.fromEntries([
  ...pairs(GEN4_SE, UNYS_SE),
  ...pairs(GEN4_FANFARE, UNYS_FANFARE),
  [GEN4_BGM.evolution, UNYS_BGM.evolution],
  // scène d'évolution
  ...['W025', 'W060C', 'W062', 'W080'].map((w) => [`SEQ_SE_DP_${w}`, `SEQ_SE_SHINKA_${w}`])
])

/** Numéros de son que le jeu demande (table des chansons GBA) -> séquence de Blanc 2 ; '' : silence. */
export const UNYS_ALIAS: Readonly<Record<number, string>> = {
  ...Object.fromEntries(Object.entries(GEN4_ALIAS).map(([id, name]) => [id, RENAMED[name] ?? ''])),
  264: UNYS_BGM.evolving // 263 = appel, 264 = boucle (Platine joue le même morceau aux deux)
}

/**
 * Monstres fixes à musique propre : le choix est lu dans le code de la ROM (gen5SongTable). Ces séquences, propres à des
 * légendaires, servent à y retrouver la fonction.
 */
export const UNYS_FIXED_MARKS: readonly string[] = ['SHIN', 'MU', 'RAI', 'UMA'].map((n) => `SEQ_BGM_VS_${n}`)
