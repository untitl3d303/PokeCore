// Arcade de Combat (Platine et HeartGold) : règles de la roulette. Les tables viennent de la ROM (gen4ArcadeData) ;
// le tirage vient de la graine de la série. Le joueur arrête le curseur : la case atteinte donne l'événement.

/** Numéros des 32 événements : 0 à 8 adversaire, 9 à 17 joueur (mêmes effets), puis le terrain et les bonus. */
export const FX = {
  hp: 0,
  poison: 1,
  paralysis: 2,
  burn: 3,
  sleep: 4,
  freeze: 5,
  berry: 6,
  item: 7,
  level: 8,
  ally: 9,
  sun: 18,
  rain: 19,
  sand: 20,
  hail: 21,
  fog: 22,
  room: 23,
  faster: 24,
  slower: 25,
  random: 26,
  swap: 27,
  point: 28,
  skip: 29,
  none: 30,
  points: 31
} as const

export const ARCADE_CELLS = 16
export const ARCADE_WIDTH = 4
export const ARCADE_SPEED = 3 // vitesse au début d'un défi (supposé)
export const ARCADE_TIMER = 30_000 // la roulette s'arrête seule (supposé, dit par un personnage du jeu)
export const ARCADE_TICK = 1000 / 30
export const ARCADE_LEVELS = 3 // niveaux gagnés (supposé)
export const ARCADE_PART = 5 // PV perdus : un cinquième (supposé)
export const ARCADE_POINTS: Record<number, number> = { [FX.point]: 1, [FX.points]: 3 } // supposé

export interface ArcadeTables {
  weights: number[][] // [palier de forme][famille]
  thresholds: number[] // forme minimale des paliers 0 à 3
  byRound: number[] // un bit par série, pour chacun des 32 événements
  byBattle: number[] // un bit par combat : échange, plus vite, moins vite, au hasard, 1 point, sans combat, 3 points
  speeds: number[] // tours (30 par seconde) par case, vitesses 0 à 7
  berries: number[][] // trois réserves selon la série (numéros d'objets DS)
  items: number[][]
  status: number[] // forme selon le nombre de statuts
  fainted: number[] // forme selon le nombre de K.O.
  turns: [number, number][] // (moins de N tours, points de forme)
  points: number[] // points de combat par série
}

export interface DsArcadeRun {
  speed: number
  random: boolean // la prochaine roulette saute au hasard
  form: number // forme au combat précédent (0 au début) : règle le penchant de la roulette
  effect: number | null // événement du combat à venir ; null = roulette pas encore arrêtée
  items: string[] // objets prêtés par la roulette aux trois créatures ('' : aucun)
}

export const arcadeRun = (): DsArcadeRun => ({ speed: ARCADE_SPEED, random: false, form: 0, effect: null, items: ['', '', ''] })

export const arcadeFamily = (effect: number): number => (effect < 9 ? 0 : effect < 18 ? 1 : effect < FX.swap ? 2 : 3)

const BY_BATTLE = [FX.swap, FX.faster, FX.slower, FX.random, FX.point, FX.skip, FX.points] as number[]

/** Événements possibles. Le brouillard est écarté : le moteur de combat ne le connaît pas. */
export function arcadeAvailable(t: ArcadeTables, round: number, battle: number): number[] {
  return t.byRound.flatMap((bits, effect) => {
    if (effect === FX.fog || !(bits & (1 << Math.min(round, 6)))) return []
    const k = BY_BATTLE.indexOf(effect)
    return k >= 0 && !(t.byBattle[k] & (1 << Math.min(battle, 6))) ? [] : [effect]
  })
}

export function arcadeTier(t: ArcadeTables, form: number): number {
  const i = t.thresholds.findIndex((s) => form >= s)
  return i < 0 ? t.thresholds.length : i
}

/** Les 16 cases : une famille selon les poids, puis un événement de cette famille (la suivante si elle est vide). */
export function arcadeGrid(t: ArcadeTables, round: number, battle: number, form: number, roll: (n: number) => number): number[] {
  const open = arcadeAvailable(t, round, battle)
  const weights = t.weights[arcadeTier(t, form)]
  return Array.from({ length: ARCADE_CELLS }, () => {
    let left = roll(100)
    let family = weights.findIndex((w) => (left -= w) < 0)
    for (let i = 0; i < 4; i++, family++) {
      const list = open.filter((e) => arcadeFamily(e) === family % 4)
      if (list.length) return list[roll(list.length)]
    }
    return FX.none
  })
}

/** Forme d'après le combat gagné : statuts et K.O. de l'équipe, durée. */
export function arcadeForm(t: ArcadeTables, statused: number, fainted: number, turns: number): number {
  const at = (table: number[], n: number): number => table[Math.min(n, table.length - 1)] ?? 0
  return at(t.status, statused) + at(t.fainted, fainted) + (t.turns.find(([limit]) => turns < limit)?.[1] ?? 0)
}

export interface ArcadeOpen {
  counter: string[]
  scene: string[]
  running: 'here' | 'other' | null
  player: string
}

export interface ArcadeSide {
  num: number
  name: string
  level: number
  item: boolean
}

export interface ArcadeState {
  inSeries: number // 1 à 7
  brain: 0 | 1 | null
  grid: number[]
  start: number // case de départ du curseur
  step: number // millisecondes par case (0 : à chaque image)
  random: boolean
  effect: number | null // événement déjà tiré
  mine: ArcadeSide[]
  theirs: ArcadeSide[]
}

export interface ArcadeNotice {
  effect: number
  lines: string[] // phrases de la ROM, emplacements remplis
  skip: boolean
}

export interface ArcadeFight {
  id: number
  brain: 0 | 1 | null
  intro: string
  win: string
  lose: string
}

export interface ArcadeArt {
  board: string // cadre avant la roulette
  wheel: string // cadre de la roulette
  tiles: { url: string; x: number; y: number }[][] // 36 animations, leurs images
}

export type DsArcadeAsk =
  | { op: 'arcadeopen' }
  | { op: 'arcadeenter'; slots: number[]; double?: boolean }
  | { op: 'arcadeexcluded' }
  | { op: 'arcadestate' }
  | { op: 'arcadestop'; cell: number | null } // null : sans écran, la case est tirée de la graine
  | { op: 'arcadenotice' }
  | { op: 'arcadeskip' }
  | { op: 'arcadefight' }
  | { op: 'arcadeart' }
