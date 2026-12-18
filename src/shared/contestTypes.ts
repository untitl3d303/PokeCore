// Concours (Émeraude) : données lues dans la ROM et constantes communes (extraction src/main/gbaContest*.ts, règles contest*.ts).
// Les numéros d'attaque sont ceux de la ROM (1 à 354) ; les espèces sont déjà en numéro national.

export const CONTEST_CATEGORIES = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const // sang-froid, beauté, grâce, intelligence, robustesse
export type ContestCategory = 0 | 1 | 2 | 3 | 4
export const CONTESTANT_COUNT = 4
export const MOVES_PER_MON = 4
export const NUM_APPEALS = 5
export const LAST_APPEAL = NUM_APPEALS - 1
export const ROM_MOVE_COUNT = 355 // attaques de la ROM (0 = aucune) ; au-delà : monstres des générations 4-5, voir neutralMove
export const EFFECT_COUNT = 48
export const NO_STRING = 255
export const NONE = 255 // « aucun candidat » (ordre de passage)
export const AI_SCRIPT_COUNT = 32

export const RANK_NAMES = ['normal', 'super', 'hyper', 'master'] as const

export interface ContestMove {
  effect: number
  category: ContestCategory
  starter: number // identifiant de départ de combo (0 = ne lance pas de combo)
  combos: number[] // départs qui font un combo avec cette attaque (4 valeurs, 0 = vide)
}

export interface ContestEffect {
  type: number // type d'effet (lu par l'IA) : 0 = attrayant, autres = brouillage, ordre, état...
  appeal: number // points d'attrait (255 = variable)
  jam: number // points de brouillage (255 = variable)
}

export interface ContestOpponent {
  species: number // numéro national (0 = inconnu)
  nickname: string
  trainer: string
  gfx: number // apparence du dresseur (numéro d'objet de carte)
  aiFlags: number // scripts d'IA actifs (bit n = script n)
  rank: number // 0 normal, 1 super, 2 hyper, 3 maître
  pools: boolean[] // 5 catégories où il peut apparaître
  moves: number[] // 4 attaques (numéros ROM)
  cool: number
  beauty: number
  cute: number
  smart: number
  tough: number
  sheen: number
  postgame: number // 0 toujours, 1 jamais après le jeu fini, 2 seulement après le jeu fini
}

export interface ContestAiData {
  base: number // adresse ROM du premier octet de `code`
  code: string // octets des scripts d'IA (base64)
  table: number[] // 32 adresses de scripts (le même script vide pour les numéros inutilisés)
}

// Phrases de l'écran (lues juste après les noms de types, et autour des phrases d'effet : les textes du jeu se suivent dans le fichier de données)
export interface ContestExtraTexts {
  appealNo: string // « Appel n° {STR1} ! Quelle attaque ? »
  appealCant: string // « Appel n° {STR1} ! Mais il ne peut pas participer ! »
  appealed: string // « {STR1} a joué {STR2} ! »
  watching: string // « {STR1} regarde les autres. »
  outOfTime: string // « Le temps d'appel est écoulé ! »
  tooNervous: string // « {STR1} est trop nerveux pour bouger. »
  repeated: string // « {STR1} déçoit en répétant un appel. »
  overGreat: string // « {STR1} : {STR3} a eu un grand succès »
  notWell: string
  crowdGoing: string
  cantNext: string // « {STR1} ne pourra pas appeler au prochain tour. »
  crowdWatch: string // « Le public continue de regarder {STR3}. »
  ignored: string // « {STR2} de {STR1} est ignoré. »
  moods: string[] // 10 : humeurs (timidité, angoisse, paresse, hésitation, peur, puis les 5 catégories)
}

export interface ContestTexts {
  extra: ContestExtraTexts
  effectDesc: string[] // 48 : description de chaque effet
  typeLabel: string[] // 5 : « attaque de type ... »
  roundResult: string[] // 32 : commentaires de fin de tour (indice = niveau d'attention 0-5 utilisé)
  appealResult: string[] // 62 : phrases d'effet (indice = numéro de phrase, voir ES)
  conditions: string[] // 5 : noms des conditions
  invalidMove: string[] // 6 : noms des attaques inconnues (une par catégorie + « ??? »)
  categories: string[] // 5 : noms des catégories de concours
  ranks: string[] // 4 : noms des rangs
}

export interface ContestData {
  moves: ContestMove[] // 355
  effects: ContestEffect[] // 48
  starterLookup: boolean[] // identifiant de départ -> combo possible
  opponents: ContestOpponent[] // 96
  ai: ContestAiData
  texts: ContestTexts
}

// Numéros des phrases d'effet (effectStringId) : indice dans ContestTexts.appealResult
export const ES = {
  MORE_CONSCIOUS: 0, NO_APPEAL: 1, SETTLE_DOWN: 2, OBLIVIOUS: 3, LESS_AWARE: 4, STOPPED_CARING: 5, STARTLE_TRY: 6, DAZZLE_TRY: 7,
  JUDGE_LOOK_AWAY: 8, UNNERVE_TRY: 9, NERVOUS: 10, UNNERVE_WAITING: 11, TAUNT_WELL: 12, REGAINED_FORM: 13, JAM_WELL: 14,
  HUSTLE_STANDOUT: 15, WORK_HARD_UNNOTICED: 16, WORK_BEFORE: 17, APPEAL_NOT_WELL: 18, WORK_PRECEDING: 19, APPEAL_NOT_WELL2: 20,
  APPEAL_NOT_SHOWN_WELL: 21, APPEAL_SLIGHTLY_WELL: 22, APPEAL_PRETTY_WELL: 23, APPEAL_EXCELLENTLY: 24, APPEAL_DUD: 25,
  APPEAL_NOT_VERY_WELL: 26, APPEAL_SLIGHTLY_WELL2: 27, APPEAL_PRETTY_WELL2: 28, APPEAL_VERY_WELL: 29, APPEAL_EXCELLENTLY2: 30,
  SAME_TYPE_GOOD: 31, DIFF_TYPE_GOOD: 32, STOOD_OUT_AS_MUCH: 33, NOT_AS_WELL: 34, CONDITION_ROSE: 35, HOT_STATUS: 36,
  MOVE_UP_LINE: 37, MOVE_BACK_LINE: 38, SCRAMBLE_ORDER: 39, JUDGE_EXPECTANTLY: 40, COMBO_WELL: 41, COMBO_VERY_WELL: 42,
  COMBO_EXCELLENT: 43, AVERT_GAZE: 44, AVOID_SEEING: 45, NOT_FAZED: 46, LITTLE_DISTRACTED: 47, ATTEMPT_STARTLE: 48,
  LOOKED_DOWN: 49, TURNED_BACK: 50, UTTER_CRY: 51, LEAPT_UP: 52, TRIPPED_OVER: 53, MESSED_UP: 54, FAILED_TARGET_NERVOUS: 55,
  FAILED_ANYONE_NERVOUS: 56, IGNORED: 57, NO_CONDITION_IMPROVE: 58, BAD_CONDITION_WEAK: 59, UNAFFECTED: 60, ATTRACTED_ATTENTION: 61
} as const

// Attaque inconnue de la ROM (monstres des générations 4-5) : effet 0 (très attrayant, 40 points, aucun effet secondaire),
// catégorie robustesse, aucun combo. Valeur neutre sûre : n'influence ni l'ordre, ni les brouillages, ni la foule hors concours de robustesse.
export const NEUTRAL_MOVE: ContestMove = { effect: 0, category: 4, starter: 0, combos: [0, 0, 0, 0] }
export const moveOf = (d: ContestData, move: number): ContestMove => (move >= 0 && move < d.moves.length ? d.moves[move] : NEUTRAL_MOVE)

// Excitation du public : ligne = catégorie du concours, colonne = catégorie de l'attaque
export const EXCITEMENT: readonly (readonly number[])[] = [
  [1, 0, -1, -1, 0],
  [0, 1, 0, -1, -1],
  [-1, 0, 1, 0, -1],
  [-1, -1, 0, 1, 0],
  [0, -1, -1, 0, 1]
]
