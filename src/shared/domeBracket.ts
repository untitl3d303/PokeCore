// Règles pures du tournoi du Dôme de Combat : places dans le tableau, adversaire de chaque tour, têtes de série, choix de 2 monstres
// sur 3, résultat des matchs entre dresseurs, attaque qui a gagné, textes de la fiche (style, statistiques). Sans ROM ni simulateur :
// les espèces et attaques viennent d'un DomeDex.
import { BRAIN_ID, DOME_ROUNDS, PLAYER_ID, type DomeMon, type DomeTrainer } from './frontierDome'

export interface DomeDex {
  species: (n: number) => { types: string[]; ability: string; baseSum: number }
  move: (n: number) => { type: string; power: number; explosion: boolean } // power 0 = attaque de statut, 1 = puissance variable
  factor: (atk: string, def: string) => number // 0, 5, 10 ou 20 (dixièmes)
}

// Place visuelle de chaque tête de série, à partir de la table des noms du tableau lue dans la ROM : [colonne 0 gauche / 1 droite, ordonnée].
// Résultat : seats[place] = tête de série ; les places vont de haut en bas, colonne de gauche puis de droite.
export function seatsFrom(names: number[][]): number[] {
  return names.map((n, seed) => ({ seed, place: n[0] * 8 + Math.round(n[1] / 16) })).sort((a, b) => a.place - b.place).map((x) => x.seed)
}

// Bloc de places qu'une tête de série peut rencontrer au tour `round` (0 à 3) : l'autre moitié de son bloc de 2^(round+1).
export function rivals(seats: number[], seed: number, round: number): number[] {
  const p = seats.indexOf(seed)
  const half = 1 << round
  const start = Math.floor(p / (half * 2)) * half * 2
  const other = p - start < half ? start + half : start
  return seats.slice(other, other + half)
}
// Adversaire encore en course (-1 : déjà éliminé, ou pas encore connu)
export function opponentOf(trainers: DomeTrainer[], seats: number[], seed: number, round: number): number {
  return rivals(seats, seed, round).find((i) => !trainers[i]?.out) ?? -1
}
// Match (0 à 14) joué par la place `place` au tour `round`, et têtes de série qui peuvent y arriver
export const matchOf = (seats: number[], seed: number, round: number): number => [0, 8, 12, 14][round] + Math.floor(seats.indexOf(seed) / (2 << round))
export function matchSeats(seats: number[], match: number): { round: number; seeds: number[] } {
  const round = match < 8 ? 0 : match < 12 ? 1 : match < 14 ? 2 : 3
  const size = 2 << round
  const at = (match - [0, 8, 12, 14][round]) * size
  return { round, seeds: seats.slice(at, at + size) }
}

// Points d'une attaque contre une espèce : 'good' et 'bad' servent au choix des 2 monstres, 'ai' au résultat des matchs.
export type PointMode = 'good' | 'bad' | 'ai'
export function movePoints(dex: DomeDex, move: number, target: number, mode: PointMode): number {
  const m = move > 0 ? dex.move(move) : null
  if (!m || m.power === 0) return 0
  const sp = dex.species(target)
  let p = 20
  if (!(sp.ability === 'levitate' && m.type === 'Ground')) {
    if (sp.ability !== 'wonderguard') for (const t of new Set(sp.types)) p = Math.floor((p * dex.factor(m.type, t)) / 10)
  }
  if (mode === 'good') return p === 20 ? 2 : p === 40 ? 4 : p === 80 ? 8 : 0
  if (mode === 'bad') return p === 0 ? 8 : p === 5 ? 4 : p === 10 ? 2 : p === 40 ? -2 : p === 80 ? -4 : 0
  return p === 0 ? -16 : p === 5 ? -8 : p === 20 ? 4 : p === 40 ? 12 : p === 80 ? 20 : 0
}

// Les 2 monstres (indices 0-2) qu'un dresseur envoie contre l'équipe du joueur : une fois sur deux les mieux placés, sinon les moins bien.
export function selectTwo(dex: DomeDex, mons: DomeMon[], player: number[], rng: () => number): number[] {
  const pick = (mode: PointMode, allowRandom: boolean): number[] | null => {
    const pts = mons.map((m) => m.moves.reduce((a, mv) => a + player.reduce((b, sp) => b + movePoints(dex, mv, sp, mode), 0), 0))
    if (pts.every((x) => x === pts[0])) {
      if (!allowRandom) return null
      const first = Math.floor(rng() * 3)
      return [first, (first + 1 + Math.floor(rng() * 2)) % 3]
    }
    return pts.map((p, i) => ({ p, i, k: rng() })).sort((a, b) => b.p - a.p || a.k - b.k).slice(0, 2).map((x) => x.i)
  }
  const [a, b]: PointMode[] = rng() < 0.5 ? ['good', 'bad'] : ['bad', 'good']
  return pick(a, false) ?? pick(b, true)!
}

// Classement : somme des statistiques des 3 monstres + (nombre de types différents x niveau) / 20
export const rankScore = (statSums: number[], types: string[], level: number): number =>
  statSums.reduce((a, b) => a + b, 0) + Math.floor((new Set(types).size * level) / 20)

export interface Ranked { trainer: DomeTrainer; score: number }
// Têtes de série : meilleur score d'abord ; à égalité le joueur passe devant, sinon le plus petit numéro de dresseur.
export function seedOrder(list: Ranked[]): DomeTrainer[] {
  const rank = (t: DomeTrainer): number => (t.id === PLAYER_ID ? -1 : t.id)
  return [...list].sort((a, b) => b.score - a.score || rank(a.trainer) - rank(b.trainer)).map((x) => x.trainer)
}
// Le chef prend la tête de série 0 ou 1 : celle qui est dans l'autre colonne du tableau que le joueur (rencontre seulement en finale).
export function placeBrain(trainers: DomeTrainer[], seats: number[], mons: DomeMon[]): void {
  const me = trainers.findIndex((t) => t.id === PLAYER_ID)
  const left = (seed: number): boolean => seats.indexOf(seed) < 8
  const k = left(me) === left(0) ? 1 : 0
  trainers[k] = { ...trainers[k], id: BRAIN_ID, mons }
}

// Attaque qui fait gagner un dresseur : la plus forte contre les 3 monstres du perdant, sans répéter celles de ses victoires d'avant.
export function winningMove(dex: DomeDex, winner: DomeTrainer, loser: DomeTrainer, used: number[]): number {
  const scores: { move: number; score: number }[] = []
  for (const m of winner.mons) {
    for (const move of m.moves) {
      const d = move > 0 ? dex.move(move) : null
      const power = !d || d.power === 0 ? 40 : d.power === 1 ? 60 : d.explosion ? Math.floor(d.power / 2) : d.power
      let score = 0
      for (const foe of loser.mons) {
        const sp = dex.species(foe.species)
        let f = 1
        let immune = false
        if (d) {
          if (sp.ability === 'levitate' && d.type === 'Ground') immune = true
          for (const t of new Set(sp.types)) f *= dex.factor(d.type, t) / 10
          if (sp.ability === 'wonderguard' && f <= 1) immune = true
        }
        score += immune || f === 0 ? 0 : f > 1 ? power * 2 : f < 1 ? Math.floor(power / 2) : power
      }
      scores.push({ move, score })
    }
  }
  const best = (list: typeof scores): number => list.reduce((b, x) => (x.score > b.score || (x.score === b.score && x.move > b.move) ? x : b), { move: 0, score: 0 }).move
  return best(scores.filter((x) => x.score > 0 && !used.includes(x.move))) || best(scores)
}

// Résout les matchs sans le joueur du tour `round`. Comme le jeu, les points s'additionnent d'un match au suivant (jamais remis à zéro).
export function decideRound(dex: DomeDex, trainers: DomeTrainer[], seats: number[], round: number, rng: () => number): void {
  let p1 = 0
  let p2 = 0
  const out = (loser: number, winner: number): void => {
    const used: number[] = []
    for (let r = 0; r < round; r++) for (const i of rivals(seats, winner, r)) if (trainers[i].out && trainers[i].outRound === r) used.push(trainers[i].move)
    trainers[loser].out = true
    trainers[loser].outRound = round
    trainers[loser].move = winningMove(dex, trainers[winner], trainers[loser], used)
  }
  const points = (a: DomeTrainer, b: DomeTrainer): number => {
    let s = 0
    for (const m of a.mons) {
      for (const mv of m.moves) for (const f of b.mons) s += movePoints(dex, mv, f.species, 'ai')
      s += Math.floor(dex.species(m.species).baseSum / 10)
    }
    return s
  }
  for (let i = 0; i < trainers.length; i++) {
    if (trainers[i].out || trainers[i].id === PLAYER_ID) continue
    const j = opponentOf(trainers, seats, i, round)
    if (j < 0 || trainers[j].id === PLAYER_ID) continue
    if (trainers[i].id === BRAIN_ID) out(j, i)
    else if (trainers[j].id === BRAIN_ID) out(i, j)
    else {
      p1 += points(trainers[i], trainers[j]) + Math.floor(rng() * 32) + i
      p2 += points(trainers[j], trainers[i]) + Math.floor(rng() * 32) + j
      if (p1 > p2 || (p1 === p2 && i > j)) out(j, i)
      else out(i, j)
    }
  }
}

export function eliminate(t: DomeTrainer, round: number, move: number, forfeit = false): void {
  t.out = true
  t.outRound = round
  t.move = move
  t.forfeit = forfeit
}
export const championOf = (trainers: DomeTrainer[]): number => trainers.findIndex((t) => !t.out)
// Tours gagnés visibles pour chaque tête de série, `done` = tours terminés
export const reachedRounds = (trainers: DomeTrainer[], done: number): number[] => trainers.map((t) => Math.min(DOME_ROUNDS, t.out ? Math.min(t.outRound, done) : done))

// Style de combat : 1re ligne de seuils entièrement atteinte par les points des 12 attaques (32e texte = aucun)
export function styleIndex(points: number[][], thresholds: number[][], mons: DomeMon[]): number {
  const sum = new Array<number>(16).fill(0)
  for (const m of mons) for (const mv of m.moves) points[mv]?.forEach((v, k) => (sum[k] += v))
  const i = thresholds.findIndex((row) => row.every((need, k) => need === 0 || (sum[k] !== 0 && sum[k] >= need)))
  return i < 0 ? thresholds.length : i
}

// Nature : statistiques montée et baissée, ordre Att, Déf, Vit, Att.Spé, Déf.Spé (les 25 natures sont rangées 5 x 5)
export function natureMods(nature: number): { up: number; down: number } {
  const up = Math.floor(nature / 5) + 1
  const down = (nature % 5) + 1
  return up === down ? { up: 0, down: 0 } : { up, down }
}
// Texte des statistiques (0 à 42) : deux fortes (0-14), une forte (15-20), deux négligées (21-35), une (36-41), équilibré (42)
export function statTextIndex(mons: DomeMon[]): number {
  const sum = [0, 0, 0, 0, 0, 0]
  const lowered = [0, 0, 0, 0, 0, 0]
  for (const m of mons) {
    const { up, down } = natureMods(m.nature)
    for (let s = 0; s < 6; s++) {
      const ev = m.evs[s] ?? 0
      sum[s] += s && s === up ? Math.floor((ev * 110) / 100) : s && s === down ? Math.floor((ev * 90) / 100) : ev
      if (s && s === down) lowered[s]++
    }
  }
  const total = sum.reduce((a, b) => a + b, 0) || 1
  const pct = sum.map((v) => Math.floor((v * 100) / total))
  const two = (a: number, b: number): number => [0, 5, 9, 12, 14][Math.min(a, b)] + (Math.abs(b - a) - 1)
  const stats = [0, 1, 2, 3, 4, 5]
  const good = stats.filter((s) => pct[s] > 29).sort((a, b) => pct[b] - pct[a]).slice(0, 2)
  if (good.length === 2) return two(good[0], good[1])
  if (good.length === 1) return 15 + good[0]
  const bad = stats.filter((s) => pct[s] === 0).sort((a, b) => lowered[b] - lowered[a] || b - a).slice(0, 2)
  if (bad.length === 2) return 21 + two(bad[0], bad[1])
  if (bad.length === 1) return 36 + bad[0]
  return 42
}

// Numéro du texte de victoire : 0 pas encore joué ; puis victoire (+0) ou titre (+1) par attaque (1), abandon (3), sans attaque (5)
export function winTextIndex(loser: DomeTrainer, final: boolean): number {
  const base = loser.forfeit ? 3 : loser.move === 0 ? 5 : 1
  return base + (final ? 1 : 0)
}
