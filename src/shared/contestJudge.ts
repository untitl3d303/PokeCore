// Concours : tour d'introduction (points de condition), ordre de passage, classements et jugement final.
import type { Contest, ContestMon } from './contestState'
import { rndInt } from './contestState'
import { CONTESTANT_COUNT, NONE, type ContestCategory } from './contestTypes'
import type { Conditions } from './pokeblock'

const CATEGORY_STATS = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const

// Points du tour d'introduction : la condition du concours + la moitié (condition voisine d'avant + condition voisine d'après + lustre).
// Voisines dans l'ordre sang-froid, beauté, grâce, intelligence, robustesse (circulaire) : la catégorie qui précède, celle qui suit.
export function introPoints(mon: Pick<ContestMon, 'cool' | 'beauty' | 'cute' | 'smart' | 'tough' | 'sheen'>, category: ContestCategory): number {
  const stat = (n: number): number => mon[CATEGORY_STATS[(n + 5) % 5]]
  return stat(category) + Math.trunc((stat(category - 1) + stat(category + 1) + mon.sheen) / 2)
}

// Foulard de couleur : +20 à la condition correspondante (plafond 255). `scarf` = catégorie 0-4 du foulard tenu, ou null.
export function applyScarf(cond: Pick<Conditions, 'cool' | 'beauty' | 'cute' | 'smart' | 'tough'>, scarf: number | null): Pick<Conditions, 'cool' | 'beauty' | 'cute' | 'smart' | 'tough'> {
  const out = { ...cond }
  if (scarf !== null && scarf >= 0 && scarf < 5) out[CATEGORY_STATS[scarf]] += 20
  for (const key of CATEGORY_STATS) out[key] = Math.min(255, Math.max(0, out[key]))
  return out
}

const random16 = (c: Pick<Contest, 'rnd'>): number => rndInt(c, 65536)
// 4 tirages tous différents (départage des égalités)
function uniqueRandoms(c: Pick<Contest, 'rnd'>): number[] {
  const out: number[] = []
  while (out.length < CONTESTANT_COUNT) {
    const v = random16(c)
    if (!out.includes(v)) out.push(v)
  }
  return out
}

// Ordre de passage. Sans classement : d'après les points d'introduction (le plus fort d'abord, égalité au tirage).
// Avec classement : d'après le classement des points d'appel (les ex aequo se partagent les places suivantes, puis tirage).
export function sortContestants(c: Contest, useRanking: boolean): void {
  const rnds = uniqueRandoms(c)
  if (!useRanking) {
    const list: number[] = []
    for (let i = 0; i < CONTESTANT_COUNT; i++) {
      let v = 0
      for (; v < list.length; v++) {
        const o = list[v]
        if (c.round1[o] < c.round1[i] || (c.round1[o] === c.round1[i] && rnds[o] < rnds[i])) break
      }
      list.splice(v, 0, i)
    }
    c.order = new Array(CONTESTANT_COUNT).fill(0)
    list.forEach((who, turn) => void (c.order[who] = turn))
    return
  }
  const scratch = new Array(CONTESTANT_COUNT).fill(NONE)
  const order = new Array(CONTESTANT_COUNT).fill(0)
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    let j = c.status[i].ranking
    while (scratch[j] !== NONE) j++
    scratch[j] = i
    order[i] = j
  }
  for (let i = 0; i < CONTESTANT_COUNT - 1; i++) {
    for (let v = CONTESTANT_COUNT - 1; v > i; v--) {
      if (c.status[v - 1].ranking === c.status[v].ranking && order[v - 1] < order[v] && rnds[v - 1] < rnds[v]) {
        const t = order[v]
        order[v] = order[v - 1]
        order[v - 1] = t
      }
    }
  }
  c.order = order
}

// Ordre du prochain appel : les tours demandés par des effets sont respectés, les autres suivent l'ordre actuel
export function applyNextTurnOrder(c: Contest): void {
  const next = [...c.order]
  const placed = new Array(CONTESTANT_COUNT).fill(false)
  let cand = 0
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    let j = c.status.findIndex((s) => s.nextTurnOrder === i)
    if (j >= 0) {
      next[j] = i
      placed[j] = true
      continue
    }
    j = 0
    for (; j < CONTESTANT_COUNT; j++) {
      if (!placed[j] && c.status[j].nextTurnOrder === NONE) {
        cand = j
        j++
        break
      }
    }
    for (; j < CONTESTANT_COUNT; j++) if (!placed[j] && c.status[j].nextTurnOrder === NONE && c.order[cand] > c.order[j]) cand = j
    next[cand] = i
    placed[cand] = true
  }
  c.order = next
  for (const s of c.status) {
    s.nextTurnOrder = NONE
    s.turnOrderMod = 0
  }
}

// Fin d'un appel : points cumulés, classement (ex aequo = meilleure place), nouvel ordre, niveau d'attention
export function rankContestants(c: Contest): void {
  for (const s of c.status) s.pointTotal += s.appeal
  const sorted = c.status.map((s) => s.pointTotal).sort((a, b) => b - a)
  c.status.forEach((s) => void (s.ranking = sorted.indexOf(s.pointTotal)))
  sortContestants(c, true)
  applyNextTurnOrder(c)
  for (const s of c.status) {
    s.attentionLevel = s.currMove === 0 ? 5 : s.appeal <= 0 ? 0 : s.appeal < 30 ? 1 : s.appeal < 60 ? 2 : s.appeal < 80 ? 3 : 4
  }
}

// Jugement final : introduction + 2 x points d'appels ; égalité : points d'introduction puis tirage
export function finalStandings(c: Contest): { round2: number[]; total: number[]; placing: number[] } {
  const round2 = c.status.map((s) => s.pointTotal * 2)
  const total = round2.map((v, i) => v + c.round1[i])
  const rnds = uniqueRandoms(c)
  let list = [0, 1, 2, 3]
  const higher = (a: number, b: number): boolean => // vrai : a doit passer derrière b
    total[a] < total[b] ? true : total[a] > total[b] ? false : c.round1[a] < c.round1[b] ? true : c.round1[a] > c.round1[b] ? false : rnds[a] < rnds[b]
  for (let i = 0; i < CONTESTANT_COUNT - 1; i++) {
    for (let j = CONTESTANT_COUNT - 1; j > i; j--) {
      if (higher(list[j - 1], list[j])) list = [...list.slice(0, j - 1), list[j], list[j - 1], ...list.slice(j + 1)]
    }
  }
  const placing = new Array(CONTESTANT_COUNT).fill(0)
  list.forEach((who, place) => void (placing[who] = place))
  return { round2, total, placing }
}
