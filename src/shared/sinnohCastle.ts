// Castel de Combat (Platine et HeartGold) : règles des points du château. Les prix viennent de la ROM (gen4CastleData) ;
// les nombres écrits ici viennent de la décompilation et ne sont pas prouvés sur la ROM (supposé).

export const CASTLE_START = 10 // points donnés à chaque série de sept
export const CASTLE_MAX = 9999
export const CASTLE_PASS = 50 // passer un tour
export const CASTLE_PASS_ROUND = 3 // à partir de la 4e série
export const CASTLE_STEP = 5 // niveaux ajoutés ou retirés à un adversaire
export const CASTLE_COST = { identity: 1, up: 1, down: 15, stats: 2, moves: 5 }

export interface CastleTables {
  items: number[] // numéros d'objets DS
  itemPrices: number[]
  berries: number[]
  berryPrices: number[]
  itemsByRank: number[] // nombre proposé aux rangs 1 à 3 (les objets ne se louent qu'à partir du rang 2)
  berriesByRank: number[]
  heal: number[] // PV, PP, les deux
  rankCosts: number[][] // [soins, objets, renseignements][rang actuel]
  points: number[] // points de combat par série
}

/** Gardé d'une série de sept à l'autre tant que les victoires se suivent. */
export interface DsCastleSave {
  cp: number
  ranks: number[] // soins (1 à 3), objets (1 à 3), renseignements (1 à 2)
  best?: number // points en main au moment du record de victoires
}

export interface DsCastleMon {
  hp: number | null // null : au maximum
  pp: number[] | null
  item: string // objet loué ('' : aucun)
}

export interface DsCastleRun {
  mons: DsCastleMon[]
  adj: number[] // -1, 0 ou +1 (cinq niveaux) pour chaque adversaire
  known: { id: boolean; stats: boolean; moves: boolean }[]
}

export const castleBlank = (): Pick<DsCastleRun, 'adj' | 'known'> => ({ adj: [0, 0, 0], known: [0, 1, 2].map(() => ({ id: false, stats: false, moves: false })) })
export const castleRun = (): DsCastleRun => ({ mons: [0, 1, 2].map(() => ({ hp: null, pp: null, item: '' })), ...castleBlank() })

export interface CastleResult {
  team: { hp: number; maxHp: number; status: boolean }[] // à la fin du combat
  ppUsed: number
  raised: number // adversaires montés de cinq niveaux
}

/** Points du château gagnés par une victoire. */
export function castleEarned(r: CastleResult): number {
  let cp = 0
  for (const m of r.team)
    if (m.hp > 0) cp += 3 + (m.hp >= m.maxHp ? 3 : m.hp >= Math.floor(m.maxHp / 2) ? 2 : 1) + (m.status ? 0 : 1)
  cp += r.ppUsed <= 5 ? 8 : r.ppUsed <= 10 ? 6 : r.ppUsed <= 15 ? 4 : 0
  cp += r.raised * 7
  return Math.max(1, cp)
}

export type CastleBuy =
  | { what: 'heal'; kind: number; slot: number } // 0 PV, 1 PP, 2 les deux
  | { what: 'rank'; rank: number } // 0 soins, 1 objets, 2 renseignements
  | { what: 'rent'; berry: boolean; index: number; slot: number; swap: boolean }
  | { what: 'identity' | 'stats' | 'moves'; slot: number }
  | { what: 'level'; slot: number; step: 1 | -1 }

export type CastleRefusal = 'cp' | 'rank' | 'none' | 'held' | 'limit'
export type CastleBought = { ok: true } | { ok: false; why: CastleRefusal }

export interface CastleMine {
  name: string
  level: number
  hp: number
  maxHp: number
  item: string
  nature: string
  ability: string
  stats: number[] // attaque, défense, attaque spéciale, défense spéciale, vitesse
  moves: { name: string; pp: number; max: number }[]
}

export interface CastleFoe {
  name: string | null // null : pas encore identifié
  level: number
  adj: number
  sheet: Omit<CastleMine, 'name' | 'level' | 'hp' | 'maxHp' | 'moves'> | null
  moves: CastleMine['moves'] | null
}

export interface CastleState {
  inSeries: number // 1 à 7
  brain: 0 | 1 | null
  canPass: boolean
  cp: number
  ranks: number[]
  mine: CastleMine[]
  foes: CastleFoe[]
  berries: { name: string; price: number }[] // proposés au rang actuel
  items: { name: string; price: number }[]
  heal: number[]
  rankCosts: number[] // prochaine montée de chaque rang (0 : au plus haut)
}

export interface CastleOpen {
  counter: string[]
  scene: string[]
  self: string[]
  foe: string[]
  running: 'here' | 'other' | null
  player: string
}

export interface CastleFight {
  id: number
  brain: 0 | 1 | null
  intro: string
  win: string
  lose: string
}

export type DsCastleAsk =
  | { op: 'castleopen' }
  | { op: 'castleexcluded' }
  | { op: 'castleenter'; slots: number[]; double?: boolean }
  | { op: 'castlestate' }
  | { op: 'castlebuy'; buy: CastleBuy }
  | { op: 'castlepass' }
  | { op: 'castlefight' }
  | { op: 'castleearned' } // points du dernier combat gagné
