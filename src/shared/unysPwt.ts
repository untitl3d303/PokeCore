// Tournoi mondial de Port Yoneuve, règles pures : ouverture des tournois, tirage des huit, tableau, matchs des autres.
// Les tables (dresseurs, tournois) sont lues dans la ROM par nds/gen5/unysPwtData.
import { unysFlag, UNYS_RESERVED } from './unysFlags'

/** Nos variables, à la suite de celles de UNYS_CUP (unysRunCup). Toutes gardées dans la partie. */
export const PWT = {
  picks: 0x7cb0, // six places de l'équipe (ou des lots prêtés), + 1
  seed: 0x7cc0, // graine du tirage : tableau, équipes et lots prêtés en découlent
  seats: 0x7cc1, // à 0x7cc8 : dresseur de chaque place, PLAYER pour le joueur
  results: 0x7cc9, // un bit par match des deux premiers tours : le premier a gagné
  won: 0x7cca, // tours déjà gagnés (un tournoi repris ne les rejoue pas)
  paid: 0x7ccb, // PCo déjà donnés
  left: 0x7ccc, // à 0x7cce : monstres encore debout après chaque tour
  rental: 0x7ccf, // groupe de lots prêtés choisi (0, 1 ou 2 : mélange)
  swaps: 0x7cd0, // à 0x7cd3 : places échangées au Mix [à moi, à moi, à lui, à lui], + 1
  beaten: 0x7cd4, // à 0x7cd7 : dresseurs 0 à 63 déjà battus
  lost: 0x7cfd, // tour perdu (+ 1) : une partie quittée là ne le rejoue pas
  records: 0x7ce0 // à 0x7cfc : victoires par compteur (0 à 16 : types ; 29 : téléchargement)
} as const

export const PLAYER = 255
export const UNYS_PWT = 'unyspwt' // demandes à la partie (main/unysPwtHost)
export const PWT_ASK = { open: 1, would: 2, seat: 3, record: 4, wins: 5, points: 6, count: 7, check: 8, allowed: 9, regulation: 10, message: 11, look: 12, cls: 13, line: 14, name: 15, species: 16, left: 17, keep: 18, bp: 19 } as const

// La partie ne voit les variables d'un script qu'à sa fin : celles du tournoi lui sont envoyées (et enregistrées)
// avant chaque combat et dès son résultat, comme une défaite ordinaire est enregistrée tout de suite.
export const cupVars = (vars: Record<number, number>): number[] => Object.entries(vars).flatMap(([k, v]) => {
  const n = Number(k)
  return (n >= 0x7ca0 && n < 0x7d00) || n === UNYS_RESERVED ? [n, v] : []
})
/** Script des matchs (réservé par l'accueil juste après le changement de carte) : repris si la partie est quittée. */
export const PWT_MATCH_SCRIPT = 10665
export const PWT_ENGINE = 1000 // « dresseur » du moteur pour un participant : 1000 + sa classe
export const RECORDS = 29
export const PWT_DRIFTVEIL_FIRST = 11
export const PWT_CHAMPIONS = 1
export const PWT_EXPERT = 2
export const PWT_DOWNLOADED = 3
export const PWT_WORLD = 10
export const RENTAL = [12, 13]
export const MIX = [14, 15]
export const TYPE_ALL = 17 // nombre de types : « tous » quand on compte les victoires d'expert
export const PWT_ANY_TYPE = 18 // dresseur d'expert qui vient quel que soit le type
const GAME_CLEARED = 2400 // drapeau du jeu (vérifié : l'accueil le teste)
const DRIFT = 18 // compteur du tournoi de Port Yoneuve
const UNOVA = 19
const LEADERS = [19, 20, 21, 22, 23]
const WORLD = 24
const WORLD_WINS = 10
const [RENTAL_RECORD, MIX_RECORD] = [25, 27]
export const PWT_COUNTS = [3, 4, 6, 4] // monstres par façon de combattre
export const MATCHES = 6

export interface PwtEntrant { type: number; rank: number; joins: number[]; home: number; expert: number; typed?: boolean }
export interface PwtRow { record: number; category: number }

export const recordOf = (tournament: number, type: number, info: PwtRow[]): number => (tournament === PWT_EXPERT ? type : info[tournament - 1]?.record ?? 0)

/** Le tournoi est-il ouvert ? counts : les 29 compteurs de victoires. */
export function pwtOpen(tournament: number, counts: number[], cleared: boolean): boolean {
  const has = (r: number): boolean => (counts[r] ?? 0) > 0
  const all = LEADERS.every(has)
  switch (tournament) {
    case PWT_CHAMPIONS: return (counts[WORLD] ?? 0) >= WORLD_WINS
    case PWT_EXPERT: case PWT_WORLD: return all
    case PWT_DRIFTVEIL_FIRST: return !has(DRIFT)
    case PWT_DOWNLOADED: case 4: case 12: case 14: return has(DRIFT)
    case 5: return cleared
    case 6: case 7: case 8: case 9: return has(UNOVA)
    case 13: return has(RENTAL_RECORD) && all
    case 15: return has(MIX_RECORD) && all
  }
  return false
}

export const pwtCleared = (flags: ReadonlySet<number>): boolean => flags.has(unysFlag(GAME_CLEARED))

/** Ligne du palmarès montrée : son tournoi est ouvert ; celle de Port Yoneuve l'est toujours. */
export function pwtListed(record: number, counts: number[], cleared: boolean): boolean {
  if (record === DRIFT || counts[record] > 0) return true
  const tournament = record < TYPE_ALL ? PWT_EXPERT
    : record === TYPE_ALL ? PWT_CHAMPIONS
    : record <= WORLD ? record - UNOVA + 5
    : 12 + record - RENTAL_RECORD
  return pwtOpen(tournament, counts, cleared)
}

/** Cette victoire ouvrirait-elle ce tournoi, encore fermé ? */
export function pwtWouldOpen(won: number, tournament: number, counts: number[], cleared: boolean, type: number, info: PwtRow[]): boolean {
  if (pwtOpen(tournament, counts, cleared)) return false
  const after = [...counts]
  const at = recordOf(won, type, info)
  after[at] = (after[at] ?? 0) + 1
  return pwtOpen(tournament, after, cleared)
}

export function pwtRandom(seed: number): (n: number) => number {
  let a = seed >>> 0
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return n > 0 ? Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n) : 0
  }
}

function eligible(t: PwtEntrant, tournament: number, type: number): boolean {
  if (tournament === PWT_CHAMPIONS || (tournament >= 5 && tournament <= 9)) return t.home === tournament
  if (tournament === PWT_EXPERT) return t.typed !== false && (t.expert === type || t.expert === PWT_ANY_TYPE)
  return t.joins.includes(tournament)
}

// [rang, nombre] à prendre ; ailleurs : sept maîtres d'arène (rang 3)
const PICKS: Record<number, [number, number][]> = {
  4: [[3, 2], [2, 1], [1, 4]],
  [PWT_DRIFTVEIL_FIRST]: [[5, 1], [4, 1], [3, 1], [1, 4]],
  12: [[3, 2], [2, 2], [1, 3]],
  14: [[3, 2], [2, 2], [1, 3]]
}

/** Les sept adversaires (numéros de dresseur), ceux qu'on n'a jamais battus d'abord. */
export function pwtPicks(trainers: PwtEntrant[], tournament: number, type: number, random: (n: number) => number, beaten: (i: number) => boolean): number[] {
  const pool = trainers.flatMap((t, i) => (eligible(t, tournament, type) ? [i] : []))
  if (tournament === PWT_CHAMPIONS) return pool.slice(0, 7)
  const got: number[] = []
  const take = (rank: number, count: number): void => {
    const left = pool.filter((i) => trainers[i].rank === rank && !got.includes(i))
    for (let k = 0; k < count && left.length; k++) {
      const fresh = left.filter((i) => i >= 64 || !beaten(i))
      const from = fresh.length ? fresh : left
      const next = from[random(from.length)]
      got.push(next)
      left.splice(left.indexOf(next), 1)
    }
  }
  const of = (rank: number): number => pool.filter((i) => trainers[i].rank === rank).length
  if (tournament === PWT_EXPERT) {
    const [three, two] = [of(3), of(2)]
    take(3, three)
    take(2, two)
    take(1, 7 - three - two)
    take(4, 7 - got.length) // il en manque pour certains types : on complète (supposé)
  } else for (const [rank, count] of PICKS[tournament] ?? [[3, 7]]) take(rank, count)
  return got.slice(0, 7).sort((a, b) => a - b)
}

// places des trois meilleurs, selon celle du joueur : le premier dans l'autre moitié, le deuxième loin aussi
const FIRST = [4, 4, 4, 4, 0, 0, 0, 0]
const SECOND = [2, 2, 0, 0, 6, 6, 4, 4]
const THIRD = [1, 0, 3, 2, 5, 4, 7, 6]

function shuffle<T>(list: T[], random: (n: number) => number): T[] {
  for (let n = list.length; n > 0; ) {
    const j = random(n)
    n--
    ;[list[n], list[j]] = [list[j], list[n]]
  }
  return list
}

/** Tableau : huit places, le joueur au hasard. */
export function pwtPlace(trainers: PwtEntrant[], picks: number[], random: (n: number) => number): number[] {
  const all = shuffle([PLAYER, ...picks], random)
  const me = all.indexOf(PLAYER)
  const others = all.filter((i) => i !== PLAYER).sort((a, b) => trainers[b].rank - trainers[a].rank)
  const seats: number[] = new Array(8).fill(-1)
  seats[me] = PLAYER
  seats[FIRST[me] + random(4)] = others[0]
  seats[SECOND[me] + random(2)] = others[1]
  seats[THIRD[me]] = others[2]
  const rest = shuffle(others.slice(3), random)
  return seats.map((s) => (s < 0 ? rest.shift()! : s))
}

/** Matchs des deux premiers tours, joués d'avance (celui du joueur ne compte pas) : bit 1 = le premier a gagné. */
export function pwtResults(trainers: PwtEntrant[], seats: number[], random: (n: number) => number, effect: (attack: number, defense: number) => number): number {
  const play = (a: number, b: number): boolean => {
    if (a === PLAYER) return true
    if (b === PLAYER) return false
    const [x, y] = [trainers[a], trainers[b]]
    if (x.rank !== y.rank) return x.rank > y.rank
    const [ex, ey] = [effect(x.type, y.type), effect(y.type, x.type)]
    if (ex === ey) return random(2) === 0
    return random(10) >= 7 ? !(ex > ey) : ex > ey
  }
  let bits = 0
  for (let m = 0; m < 4; m++) if (play(seats[m * 2], seats[m * 2 + 1])) bits |= 1 << m
  const winner = (m: number): number => seats[m * 2 + ((bits >> m) & 1 ? 0 : 1)]
  for (let m = 0; m < 2; m++) if (play(winner(m * 2), winner(m * 2 + 1))) bits |= 1 << (4 + m)
  return bits
}

// match d'avant d'où vient l'adversaire de chaque place
const SEMI = [1, 1, 0, 0, 3, 3, 2, 2]
const FINAL = [1, 1, 1, 1, 0, 0, 0, 0]

/** Place de l'adversaire du joueur au tour 0, 1 ou 2. */
export function pwtOpponentSeat(seats: number[], results: number, round: number): number {
  const me = seats.indexOf(PLAYER)
  if (round <= 0) return me ^ 1
  const first = (m: number): number => m * 2 + ((results >> m) & 1 ? 0 : 1)
  if (round === 1) return first(SEMI[me])
  const other = FINAL[me]
  return first(other * 2 + ((results >> (4 + other)) & 1 ? 0 : 1))
}

export interface PwtBoard {
  seats: number[] // huit dresseurs, PLAYER pour le joueur
  winners: number[][] // places qualifiées après chaque tour joué : 4, 2, puis le vainqueur
}

/** Ce que l'écran du stade montre : played = nombre de tours joués. */
export function pwtBoard(vars: Record<number, number>, played: number): PwtBoard {
  const seats = Array.from({ length: 8 }, (_, i) => vars[PWT.seats + i] ?? 0)
  const results = vars[PWT.results] ?? 0
  const me = seats.indexOf(PLAYER)
  const winners: number[][] = []
  let alive = [0, 1, 2, 3, 4, 5, 6, 7]
  for (let round = 0; round < Math.min(3, played); round++) {
    const from = alive
    alive = Array.from({ length: from.length / 2 }, (_, m) => {
      const [a, b] = [from[m * 2], from[m * 2 + 1]]
      // le match du joueur : lui s'il a gagné ce tour, l'autre sinon ; les autres : le résultat tiré d'avance
      if (a === me || b === me) return (vars[PWT.won] ?? 0) > round ? me : a === me ? b : a
      if (round === 2) return a // la finale sans le joueur n'existe pas
      return (results >> (round === 0 ? m : 4 + m)) & 1 ? a : b
    })
    winners.push(alive)
  }
  return { seats, winners }
}
