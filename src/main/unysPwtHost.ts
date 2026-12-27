// Ce que les scripts du tournoi mondial demandent à la partie : réponses tirées des tables de la ROM (PWT_ASK).
import { Dex } from '@pkmn/dex'
import type { SaveData } from '@shared/mon'
import { PWT_ASK, PWT_COUNTS, PWT_EXPERT, pwtOpen, pwtPicks, pwtPlace, pwtRandom, pwtResults, pwtWouldOpen, recordOf, RECORDS, TYPE_ALL } from '@shared/unysPwt'
import { UNYS_CUP } from '@shared/unysRunCup'
import { readUnysPwt, type PwtData } from './nds/gen5/unysPwtData'
import { unysRom } from './unysData'
import { pwtAllowed, pwtCanEnter, pwtLeft, pwtRentals, pwtSides, pwtTogether, setupOf, ruleIndex, TYPES, type PwtSetup } from './unysPwtTeams'

const IMMUNE_TO = 3
const EXPERT_SHIFT = 4 // les tournois d'experts ont leurs quatre messages après les autres

/** Efficacité d'un type sur un autre : 0 nulle, 1 faible, 2 normale, 3 forte. */
function effect(attack: number, defense: number): number {
  const [a, d] = [TYPES[attack], TYPES[defense]]
  if (!a || !d) return 2
  const taken = Dex.forGen(5).types.get(d).damageTaken[a]
  return taken === IMMUNE_TO ? 0 : taken === 2 ? 1 : taken === 1 ? 3 : 2
}

function setupFrom(a: number[]): PwtSetup {
  return { tournament: a[0], style: a[1], type: a[2], seed: 0, rental: 0 }
}

/** Tableau du tournoi : huit places puis le résultat des matchs des autres. */
export function pwtDraw(data: PwtData, tournament: number, type: number, seed: number, beaten: number[]): { seats: number[]; results: number } {
  const random = pwtRandom(seed + 1)
  const picks = pwtPicks(data.trainers, tournament, type, random, (i) => ((beaten[i >> 4] ?? 0) >> (i & 15) & 1) === 1)
  const seats = pwtPlace(data.trainers, picks, random)
  return { seats, results: pwtResults(data.trainers, seats, random, effect) }
}

export async function unysPwtAsk(a: number[], save: SaveData): Promise<number> {
  if (a[0] === PWT_ASK.keep) { // [clé, valeur, ...] : variables du tournoi, au milieu d'un script
    for (let i = 1; i + 1 < a.length; i += 2) save.story.vars[a[i]] = a[i + 1]
    return 0
  }
  if (a[0] === PWT_ASK.bp) return save.story.vars[UNYS_CUP.points] ?? 0
  const rom = await unysRom()
  const data = rom && readUnysPwt(rom)
  if (!data) return 0
  const [ask, ...v] = a
  switch (ask) {
    case PWT_ASK.open: { // [tournoi, guichet, jeu fini, ...compteurs]
      const [tournament, category, cleared, ...counts] = v
      return data.info[tournament - 1]?.category === category && pwtOpen(tournament, counts, cleared === 1) ? 1 : 0
    }
    case PWT_ASK.would: { // [gagné, tournoi visé, jeu fini, type, ...compteurs]
      const [won, tournament, cleared, type, ...counts] = v
      return pwtWouldOpen(won, tournament, counts, cleared === 1, type, data.info) ? 1 : 0
    }
    case PWT_ASK.seat: { // [place (8 : les résultats), tournoi, type, graine, ...battus]
      const [at, tournament, type, seed, ...beaten] = v
      const drawn = pwtDraw(data, tournament, type, seed, beaten)
      return at < 8 ? drawn.seats[at] : drawn.results
    }
    case PWT_ASK.record: return recordOf(v[0], v[1], data.info)
    case PWT_ASK.wins: { // [tournoi (0 : tous), type, ...compteurs]
      const [tournament, type, ...counts] = v
      const some = (from: number, to: number): number => counts.slice(from, to).reduce((s, n) => s + n, 0)
      if (!tournament) return some(0, RECORDS)
      if (tournament === PWT_EXPERT && type >= TYPE_ALL) return some(0, TYPE_ALL)
      return counts[recordOf(tournament, type, data.info)] ?? 0
    }
    case PWT_ASK.points: { // [tournoi, façon, ...monstres debout par tour]
      const [tournament, style, ...left] = v
      const fixed = data.info[tournament - 1]?.points ?? []
      return fixed.some((n) => n > 0) ? fixed[style] ?? 0 : left.reduce((s, n) => s + n, 0)
    }
    case PWT_ASK.count: return PWT_COUNTS[v[0]] ?? PWT_COUNTS[0]
    case PWT_ASK.check: return pwtCanEnter(data, setupFrom(v), save.party) ? 0 : 3
    case PWT_ASK.allowed: { // [tournoi, façon, type, ...places déjà prises, candidate]
      const s = setupFrom(v)
      const [candidate, ...taken] = v.slice(3).reverse()
      const m = save.party[candidate]
      return m && pwtAllowed(data, s, m) && taken.every((i) => pwtTogether(data, s, save.party[i], m)) ? 1 : 0
    }
    case PWT_ASK.regulation: return data.ruleFirst + ruleIndex(data, v[0], v[1])
    case PWT_ASK.message: return (data.messages.get(data.ruleFirst + ruleIndex(data, v[0], v[1])) ?? 0) + (v[0] === PWT_EXPERT ? EXPERT_SHIFT : 0)
    case PWT_ASK.look: return data.trainers[v[0]]?.look ?? 0
    case PWT_ASK.cls: return data.trainers[v[0]]?.cls ?? 0
    case PWT_ASK.line: { // [tournoi, dresseur] -> sa première phrase
      const [prize, plain] = [v[0] === 12 || v[0] === 13 ? 1 : 0, v[1] < data.lines.length ? v[1] : 0]
      return data.lines[plain][prize]
    }
    case PWT_ASK.name: return data.info[v[0] - 1]?.name ?? 0
    case PWT_ASK.species: { // [lequel : 0 et 1 à moi, 2 et 3 à lui, 4 les lots prêtés ; place]
      const [which, slot] = v
      const vars = save.story.vars
      const sides = which <= 3 ? pwtSides(data, vars, save.party) : null
      const m = which > 3 ? pwtRentals(data, setupOf(vars))[slot] : sides && (which <= 1 ? sides.team : sides.foes)[slot]
      return m ? Dex.forGen(5).species.get(m.species).num : 0
    }
    case PWT_ASK.left: return pwtLeft() || PWT_COUNTS[save.story.vars[UNYS_CUP.style] ?? 0]
  }
  return 0
}
