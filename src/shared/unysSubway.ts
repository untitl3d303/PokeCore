import type { SaveData, SaveLocation } from './mon'
// Métro de Combat, règles pures : variables de la partie, façons de jouer, tranches de dresseurs, PCo.
// Les tables (dresseurs, tranches, PCo) sont lues dans la ROM par nds/gen5/unysSubwayData.

/** Nos variables, gardées dans la partie. Les PCo vont dans UNYS_CUP.points, avec ceux du tournoi. */
export const SUB = {
  mode: 0x7e40, // façon de jouer en cours (MODE)
  saved: 0x7e41, // une série est enregistrée (pause)
  round: 0x7e42, // rames gagnées dans la série en cours (0 à 7)
  partner: 0x7e43,
  fixed: 0x7e44, // gain fixé par le script
  wins: 0x7e45, // victoires d'affilée
  fighting: 0x7e46, // 1 pendant un combat : la partie sait alors qui engager
  won: 0x7e47, // résultat du dernier combat
  winMax: 0x7e48,
  seed: 0x7e49, // tirage des équipes de la série : un combat repris retrouve les mêmes
  flags: 0x7e4a, // trains finis, explication du partenaire vue
  back: 0x7e4b, // quai où l'on revient après la pause (façon + 1)
  partnerSeed: 0x7e4c,
  car: 0x7e4d, // on est dans une rame : un enregistrement écrit le quai
  home: 0x7ea0, // à 0x7ea3 : ce quai (groupe, carte, x, y)
  slots: 0x7e50, // à 0x7e53 : places engagées, + 1
  trainers: 0x7e60, // à 0x7e6d : dresseurs des sept rames (deux par rame en Multi)
  streak: 0x7e70, // à 0x7e78 : série de chaque façon
  best: 0x7e80, // à 0x7e88 : record
  stage: 0x7e90 // à 0x7e98 : séries de sept commencées (0 : aucune en cours)
} as const

export const MODE = { single: 0, double: 1, multi: 2, friendMulti: 3, wifi: 4, superSingle: 5, superDouble: 6, superMulti: 7, superFriendMulti: 8 } as const
export const MODES = 9
export const MAX_COUNT = 9999
export const ROUNDS = 7
export const UNYS_SUB = 'unyssub' // demandes à la partie (main/unysSubwayHost)
export const SUB_ASK = { draw: 1, cls: 2, look: 3, girl: 4, can: 5, allowed: 6, points: 7, regulation: 8, check: 9, passenger: 10 } as const

export const isSuper = (mode: number): boolean => mode >= MODE.superSingle
export const isMulti = (mode: number): boolean => [MODE.multi, MODE.friendMulti, MODE.superMulti, MODE.superFriendMulti].includes(mode as 2)
export const isDouble = (mode: number): boolean => mode === MODE.double || mode === MODE.superDouble
/** Monstres engagés par le joueur. */
export const members = (mode: number): number => (isMulti(mode) ? 2 : isDouble(mode) ? 4 : 3)
/** Bit « train fini » de chaque façon ; null : la façon n'en a pas (compte comme fini). */
export const clearBit = (mode: number): number | null => [4, 5, 6, 6, null, 7, 8, 9, 9][mode] ?? null
export const INTRO_BIT = 10

export interface SubRanges { normal: number[][]; normalLast: number[][]; super: number[][]; superLast: number[][]; superTop: number[] }
/** Les fiches à part, à la fin de la table : les six partenaires puis les huit chefs (vérifié par leurs noms). */
export const PARTNERS_FROM_END = 14
export const BOSSES_FROM_END = 8

/** Dernière série d'un train (compte de 0) : la 3e, ou la 7e sur un Super ; le chef est dans la septième rame. */
const BOSS_STAGE = [2, 6]
const BOSS_ROUND = 6

/** Chef de la rame `index` de la série `stage`, ou null. `side` : lequel des deux en Multi. */
export function subBoss(total: number, mode: number, stage: number, index: number, side: number): number | null {
  const sup = isSuper(mode) ? 1 : 0
  if (index !== BOSS_ROUND || stage !== BOSS_STAGE[sup]) return null
  const first = total - BOSSES_FROM_END
  if (isMulti(mode)) return first + 4 + sup * 2 + (side ? 0 : 1)
  return first + (isDouble(mode) ? 2 : 0) + sup
}

/** Tranche [premier, dernier] où l'on tire le dresseur d'une rame. */
export function subRange(ranges: SubRanges, mode: number, stage: number, index: number): number[] {
  const last = index === BOSS_ROUND
  if (!isSuper(mode)) return last && stage < ranges.normalLast.length ? ranges.normalLast[stage] : ranges.normal[Math.min(stage, ranges.normal.length - 1)]
  if (stage >= ranges.super.length) return ranges.superTop
  return last ? ranges.superLast[stage] : ranges.super[stage]
}

/** IV des lots d'un dresseur, selon son rang dans la table (comparaisons du code du jeu, pas de table). */
export function subIv(trainer: number): number {
  const steps = [[50, 3], [70, 6], [90, 9], [110, 12], [160, 15], [180, 18], [200, 21]]
  return steps.find(([under]) => trainer < under)?.[1] ?? 31
}

/** Ligne des PCo d'une façon : simple, Super simple, duo, Super duo, multi, Super multi, Wi-Fi. */
const POINT_ROW = [0, 2, 4, 4, 6, 1, 3, 5, 5]
const FIXED = [10, 30]
/** PCo d'une série de sept ; `stage` : séries finies, celle-ci comprise. */
export function subPoints(table: number[][], mode: number, stage: number, fixed: boolean): number {
  if (fixed) return FIXED[isSuper(mode) ? 1 : 0]
  const row = table[POINT_ROW[mode] ?? 0]
  return row[Math.max(0, Math.min(row.length - 1, stage - 1))] || 1
}

/** Variables à envoyer à la partie avant un combat : toutes celles de la série, et les points. */
export const subKeep = (vars: Record<number, number>): number[] => Object.entries(vars).flatMap(([k, v]) => [Number(k), v])

/** Enregistré dans une rame : la partie reprendra sur le quai, et la série non mise en pause sera perdue (comme le jeu). */
export function unysSafeLocation(location: SaveLocation, story: SaveData['story']): SaveLocation {
  const v = story.vars
  if (!v[SUB.car]) return location
  return { group: v[SUB.home], index: v[SUB.home + 1], x: v[SUB.home + 2], y: v[SUB.home + 3] }
}
