// Tableau d'un tournoi de l'Arène (4 ou 8 places), élimination directe. Pur : l'hôte le fait avancer et l'envoie à tous.
// Choix du joueur (step 506) : le 1er tour d'un tournoi à 8 se joue en même temps ; demi-finales et finale une par une
// (les autres regardent). Places vides = exempts : l'adversaire passe au tour suivant sans combattre.

export interface CupMatch {
  a: string | null // joueur du haut (null = pas encore connu, ou place vide)
  b: string | null
  wins: [number, number] // manches gagnées (au meilleur des 3)
  winner: string | null
  done: boolean // match décidé (vainqueur, exempt, ou personne si les 2 places sont vides)
  live?: string // id du combat en cours
}

export interface ArenaCup {
  size: 4 | 8
  bestOf: 1 | 3
  rounds: CupMatch[][] // 0 = 1er tour ; le dernier = la finale
  champion: string | null
}

export type MatchRef = [round: number, index: number]

const empty = (): CupMatch => ({ a: null, b: null, wins: [0, 0], winner: null, done: false })

// Nouveau tournoi : place 0 contre 1, 2 contre 3...
export function makeCup(seats: (string | null)[], size: 4 | 8, bestOf: 1 | 3): ArenaCup {
  const rounds: CupMatch[][] = []
  for (let n = size / 2; n >= 1; n /= 2) rounds.push(Array.from({ length: n }, empty))
  rounds[0].forEach((m, i) => {
    m.a = seats[2 * i] ?? null
    m.b = seats[2 * i + 1] ?? null
  })
  return settle({ size, bestOf, rounds, champion: null })
}

// Exempts et vainqueurs montent au tour suivant.
function settle(cup: ArenaCup): ArenaCup {
  cup.rounds.forEach((round, r) => {
    round.forEach((m, i) => {
      if (r > 0) {
        const fa = cup.rounds[r - 1][2 * i]
        const fb = cup.rounds[r - 1][2 * i + 1]
        m.a = fa.done ? fa.winner : null // le vainqueur monte tout de suite (affiché), le match attend l'autre
        m.b = fb.done ? fb.winner : null
        if (!fa.done || !fb.done) return
      }
      if (m.done) return
      if (!m.a || !m.b) {
        m.winner = m.a ?? m.b
        m.done = true
      }
    })
  })
  const final = cup.rounds[cup.rounds.length - 1][0]
  cup.champion = final.done ? final.winner : null
  return cup
}

const copy = (cup: ArenaCup): ArenaCup => structuredClone(cup)

// Demi-finales et finale : un combat à la fois.
export const isSeparate = (cup: ArenaCup, round: number): boolean => round >= cup.rounds.length - 2

export const cupOver = (cup: ArenaCup): boolean => cup.rounds[cup.rounds.length - 1][0].done

// Matchs à lancer maintenant : ceux du plus petit tour pas fini ; tous ensemble au 1er tour à 8, sinon un seul (et rien si un combat tourne).
export function nextMatches(cup: ArenaCup): MatchRef[] {
  const r = cup.rounds.findIndex((round) => round.some((m) => !m.done))
  if (r < 0) return []
  const ready = cup.rounds[r].map((m, i) => ({ m, i })).filter(({ m }) => !m.done && !m.live && m.a && m.b)
  if (!isSeparate(cup, r)) return ready.map(({ i }) => [r, i])
  if (cup.rounds.some((round) => round.some((m) => m.live))) return []
  return ready.slice(0, 1).map(({ i }) => [r, i])
}

export const matchAt = (cup: ArenaCup, [r, i]: MatchRef): CupMatch | undefined => cup.rounds[r]?.[i]

export function setLive(cup: ArenaCup, ref: MatchRef, id: string | null): ArenaCup {
  const c = copy(cup)
  const m = matchAt(c, ref)
  if (m) {
    if (id) m.live = id
    else delete m.live
  }
  return c
}

// Une manche finie : `side` 0 = a, 1 = b. Le match est gagné à 1 manche (ou 2 au meilleur des 3).
export function recordGame(cup: ArenaCup, ref: MatchRef, side: 0 | 1): ArenaCup {
  const c = copy(cup)
  const m = matchAt(c, ref)
  if (!m || m.done) return c
  delete m.live
  m.wins[side]++
  if (m.wins[side] >= (c.bestOf === 3 ? 2 : 1)) {
    m.winner = side === 0 ? m.a : m.b
    m.done = true
  }
  return settle(c)
}

// Forfait (absent, équipe refusée, déconnexion) : l'autre gagne le match.
export function walkover(cup: ArenaCup, ref: MatchRef, loser: 0 | 1): ArenaCup {
  const c = copy(cup)
  const m = matchAt(c, ref)
  if (!m || m.done) return c
  delete m.live
  m.winner = loser === 0 ? m.b : m.a
  m.done = true
  return settle(c)
}

// Nom du tour pour l'écran.
export function roundName(cup: ArenaCup, r: number): [string, string] {
  const fromEnd = cup.rounds.length - 1 - r
  return fromEnd === 0 ? ['Finale', 'Final'] : fromEnd === 1 ? ['Demi-finales', 'Semi-finals'] : ['Quarts de finale', 'Quarter-finals']
}
