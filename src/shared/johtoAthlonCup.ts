// Pokéathlon : règles des coupes, indépendantes du jeu des épreuves (aucune n'est encore jouable).
import { addMedal, ATHLON_STATS, type AthlonSave, type AthlonStat } from './johtoAthlon'

/** Les dix épreuves, dans l'ordre de leurs noms dans la ROM. */
export const ATHLON_EVENTS = ['hurdle', 'pennant', 'push', 'block', 'disc', 'lamp', 'relay', 'ring', 'snow', 'goal'] as const
export type AthlonEvent = (typeof ATHLON_EVENTS)[number]

/** Performance récompensée par chacune des cinq coupes, dans l'ordre du comptoir. */
export const CUP_STATS: AthlonStat[] = ['speed', 'power', 'skill', 'stamina', 'jump']

/** Classement des équipes (indices, la première gagne) ; `low` : un temps, le plus court gagne. Égalité : tirage. */
export function rankTeams(scores: number[], random: () => number, low = false): number[] {
  return scores
    .map((score, team) => ({ score, team, draw: random() }))
    .sort((a, b) => (low ? a.score - b.score : b.score - a.score) || a.draw - b.draw)
    .map((t) => t.team)
}

/** Coupe gagnée : la médaille de sa performance aux trois participants ; rend le nombre de nouvelles. */
export function awardCupMedals(save: AthlonSave, cup: number, species: number[], rank: number): number {
  const stat = CUP_STATS[cup]
  if (rank !== 0 || !stat) return 0 // coupes à deux performances et grand maître : pas ici
  return species.filter((s) => addMedal(save, s, ATHLON_STATS.indexOf(stat))).length
}
