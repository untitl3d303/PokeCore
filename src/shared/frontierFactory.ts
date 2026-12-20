// Usine de combat de la Zone de Combat (Émeraude) : règles pures. On loue 3 monstres parmi 6 (ils ne remplacent jamais l'équipe du joueur),
// 7 combats de suite, échange d'un monstre après chaque victoire contre un monstre du dresseur battu. Plus on a échangé, meilleurs sont
// les monstres proposés. Tables (tranches de fiches, IV, styles) lues dans la ROM (src/main/gbaFactory.ts) ; état dans save.tent.halls.factory.
import type { RentalMon, TentState } from './battleTent'
import { HIGH_TIER_FROM, LVL_50, STAGES, scaledTrainerId, type FrontierData } from './frontier'

export interface FactoryTables {
  ranges: number[][] // 16 couples (début, fin) de fiches : niveau 50 (8 numéros de défi) puis niveau ouvert
  ivs: number[][] // [numéro de défi][série normale, dernier combat]
  styles: number[][] // 7 listes d'attaques, une par style de combat (style = rang + 1)
  required: number[] // nombre d'attaques de la liste exigé pour chaque style
}

export const FACTORY_PARTY = 3 // FRONTIER_PARTY_SIZE
export const FACTORY_OFFER = 6 // SELECTABLE_MONS_COUNT
export const UNOWN = 201
export const NUM_TYPES = 18 // NUMBER_OF_MON_TYPES : « pas de type préféré »
export const FACTORY_STYLES = 8 // FACTORY_NUM_STYLES : « style souple » (aucun style ne ressort)
export const LEVEL_OPEN_FIXED = 100 // FRONTIER_MAX_LEVEL_OPEN (MAX_LEVEL) : niveau des monstres de l'Usine en niveau ouvert

// Données de l'Usine : FACTORY_DATA_*
export const FACTORY_DATA_STREAK = 1
export const FACTORY_DATA_ACTIVE = 2
export const FACTORY_DATA_SWAPS = 3

// Sous-fonctions de CallBattleFactoryFunction (VAR_0x8004)
export const FACTORY_INIT = 0
export const FACTORY_GET = 1
export const FACTORY_SET = 2
export const FACTORY_SAVE = 3
export const FACTORY_RENT = 6
export const FACTORY_SWAP = 7
export const FACTORY_SET_SWAPPED = 8
export const FACTORY_SET_OPPONENT_MONS = 9
export const FACTORY_SET_PARTIES = 10
export const FACTORY_SET_OPPONENT_GFX = 11
export const FACTORY_GENERATE_OPPONENT = 12
export const FACTORY_GENERATE_RENTALS = 13
export const FACTORY_OPPONENT_TYPE = 14
export const FACTORY_OPPONENT_STYLE = 15
export const FACTORY_RESET_ITEMS = 16
export const FACTORY_SUBFUNCS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]

// Type du jeu (ordre de la 3e génération, le type « ??? » est à 9) d'après le nom du type
export const GAME_TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', '???', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']

// GetFactoryMonFixedIV : numéro de défi 8 et plus = dernière ligne
export function factoryFixedIv(t: Pick<FactoryTables, 'ivs'>, challengeNum: number, last: boolean): number {
  const row = t.ivs[Math.min(t.ivs.length - 1, Math.max(0, challengeNum))]
  return row?.[last ? 1 : 0] ?? 31
}

// GetNumPastRentalsRank : plus on a échangé, plus de monstres proposés viennent d'une meilleure tranche
export function rentalRank(rents: number): number {
  return rents < 15 ? 0 : rents < 22 ? 1 : rents < 29 ? 2 : rents < 36 ? 3 : rents < 43 ? 4 : 5
}

// GetFactoryMonId : fiche au hasard dans la tranche du numéro de défi (la suivante pour les meilleurs monstres)
export function factoryMonId(t: Pick<FactoryTables, 'ranges'>, lvl: number, challengeNum: number, better: boolean, rng: () => number): number {
  const adder = lvl === LVL_50 ? 0 : 8
  const row = challengeNum < 7 ? adder + challengeNum + (better ? 1 : 0) : adder + 7
  const [lo, hi] = t.ranges[row] ?? [0, 0]
  return lo + Math.floor(rng() * (hi - lo + 1))
}

const rental = (id: number, iv: number, rng: () => number): RentalMon => ({ id, ability: rng() < 0.5 ? 0 : 1, female: rng() < 0.5, iv })

// GenerateInitialRentalMons : 6 monstres, jamais deux fois la même fiche, une seule paire d'une même espèce, jamais deux fois le même objet tenu.
export function generateFactoryRentals(f: Pick<FrontierData, 'mons'>, t: FactoryTables, lvl: number, streak: number, rents: number, rng: () => number): RentalMon[] {
  const challengeNum = Math.floor(streak / STAGES)
  const rank = rentalRank(rents)
  const out: RentalMon[] = []
  let current = 0
  for (let guard = 0; out.length < FACTORY_OFFER && guard < 100000; guard++) {
    const i = out.length
    const id = factoryMonId(t, lvl, challengeNum, i < rank, rng)
    const m = f.mons[id]
    if (!m || m.species === UNOWN) continue
    let broke = false
    for (const r of out) {
      if (r.id === id) { broke = true; break }
      if (f.mons[r.id].species === m.species) {
        if (current === 0) current = m.species
        else { broke = true; break }
      }
    }
    if (broke) continue
    for (const r of out) {
      if (m.item !== 0 && f.mons[r.id].item === m.item) {
        if (m.species === current) current = 0
        broke = true
        break
      }
    }
    if (broke) continue
    out.push(rental(id, factoryFixedIv(t, challengeNum + (i < rank ? 1 : 0), false), rng))
  }
  return out
}

// Monstres déjà loués ou proposés (ceux de l'adversaire ne doivent pas leur ressembler) : l'offre au premier combat, puis l'équipe et
// les monstres du dernier dresseur battu.
const taken = (s: TentState): RentalMon[] => (s.team.length === FACTORY_PARTY ? [...s.team, ...s.lastFoes] : s.offer)

// Nouvelle équipe de `count` monstres tirée dans la tranche du défi : ni Zarbi, ni espèce des monstres loués, ni espèce ou objet en double,
// pas de fiche « haut niveau » au niveau 50. `ban` = fiches interdites (maître : les monstres loués eux-mêmes).
function pickMons(f: Pick<FrontierData, 'mons'>, t: FactoryTables, lvl: number, challengeNum: number, iv: number, avoid: RentalMon[], bySpecies: boolean, rng: () => number): RentalMon[] {
  const foes: RentalMon[] = []
  for (let guard = 0; foes.length < FACTORY_PARTY && guard < 100000; guard++) {
    const id = factoryMonId(t, lvl, challengeNum, false, rng)
    const m = f.mons[id]
    if (!m || m.species === UNOWN) continue
    if (avoid.some((r) => (bySpecies ? f.mons[r.id]?.species === m.species : r.id === id))) continue
    if (lvl === LVL_50 && id > HIGH_TIER_FROM) continue
    if (foes.some((r) => f.mons[r.id].species === m.species || (m.item !== 0 && f.mons[r.id].item === m.item))) continue
    foes.push(rental(id, iv, rng))
  }
  return foes
}

// GenerateOpponentMons : dresseur pas encore rencontré dans ce défi, puis ses 3 monstres (IV plus hauts au dernier combat)
export function generateFactoryOpponent(f: FrontierData, t: FactoryTables, s: TentState, lvl: number, streak: number, rng: () => number): void {
  const challengeNum = Math.floor(streak / STAGES)
  let id = 0
  for (let guard = 0; guard < 10000; guard++) {
    id = scaledTrainerId(f, challengeNum, s.battleNum, rng)
    if (!s.trainerIds.slice(0, s.battleNum).includes(id)) break
  }
  if (s.battleNum + 1 < STAGES) s.trainerIds[s.battleNum] = id
  s.opponent = id
  s.foes = pickMons(f, t, lvl, challengeNum, factoryFixedIv(t, challengeNum, s.battleNum + 1 >= STAGES), taken(s), true, rng)
}

// FillFactoryBrainParty : l'équipe du maître est tirée au hasard dans la tranche du défi, sans les monstres loués, avec les IV du défi + 2.
export function factoryBrainTeam(f: Pick<FrontierData, 'mons'>, t: FactoryTables, s: TentState, lvl: number, streak: number, rng: () => number): RentalMon[] {
  const challengeNum = Math.floor(streak / STAGES)
  return pickMons(f, t, lvl, challengeNum, factoryFixedIv(t, challengeNum + 2, false), taken(s), false, rng)
}

// GetOpponentMostCommonMonType : le type qui ressort seul dans l'équipe adverse (ex æquo = aucun type préféré = NUM_TYPES).
// `types` : types du jeu (numéros) de chaque monstre ; le 2e type vaut le 1er pour un monstre d'un seul type.
export function mostCommonType(types: [number, number][]): number {
  const counts = new Array<number>(NUM_TYPES).fill(0)
  for (const [a, b] of types) {
    counts[a]++
    if (a !== b) counts[b]++
  }
  let top0 = 0
  let top1 = 0
  for (let i = 1; i < NUM_TYPES; i++) {
    if (counts[top0] < counts[i]) top0 = i
    else if (counts[top0] === counts[i]) top1 = i
  }
  if (counts[top0] === 0) return NUM_TYPES
  if (counts[top0] > counts[top1]) return top0
  return top0 === top1 ? top0 : NUM_TYPES
}

// GetOpponentBattleStyle : style dont l'équipe adverse a assez d'attaques ; 0 = aucun, FACTORY_STYLES = trop de styles (souple)
export function battleStyle(t: Pick<FactoryTables, 'styles' | 'required'>, moves: number[][]): number {
  const points = new Array<number>(FACTORY_STYLES).fill(0)
  for (const ms of moves) {
    for (const m of ms) {
      const k = t.styles.findIndex((l) => l.includes(m))
      points[k + 1]++ // k = -1 : aucun style (case 0)
    }
  }
  let style = 0
  let count = 0
  for (let i = 1; i < FACTORY_STYLES; i++) {
    if (points[i] >= (t.required[i - 1] ?? 99)) {
      style = i
      count++
    }
  }
  return count > 2 ? FACTORY_STYLES : style
}
