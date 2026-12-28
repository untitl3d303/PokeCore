// Duos en ligne (2J scindé, « Ensemble ») : deux joueurs du même PC. Ils entrent à deux, jouent dans la même équipe,
// et la place du second est gardée le temps que sa moitié d'écran arrive. Logique pure, commune au salon et à la partie.
import { MAX_TEAMS, TEAM_SIZE } from './teams'

export const HOLD_MS = 60000 // place gardée au partenaire

export interface Duoable {
  team: number
  duo?: string // identifiant de son partenaire
}
type IdOf<T> = (p: T) => string

/** Le partenaire de `p`, présent et d'accord des deux côtés. */
export function partner<T extends Duoable>(players: readonly T[], p: T | undefined, id: IdOf<T>): T | undefined {
  return p?.duo ? players.find((q) => q !== p && id(q) === p.duo && q.duo === id(p)) : undefined
}

/** Entrée de `me` (et de `duo`) : les places gardées ensuite, ou null s'il n'y a pas assez de place. */
export function seats(ids: string[], held: string[] | undefined, capacity: number, me: string, duo?: string): string[] | null {
  const next = (held ?? []).filter((n) => n !== me)
  if (duo && !ids.includes(duo) && !next.includes(duo)) next.push(duo)
  return ids.length + 1 + next.length > capacity ? null : next
}

/** Place quelqu'un dans une équipe, avec son partenaire s'il est là ; null = pas assez de place. */
export function moveTeam<T extends Duoable>(players: T[], target: T, team: number, id: IdOf<T>, alone = false): T[] | null {
  const mate = partner(players, target, id), who = mate ? [target, mate] : [target]
  if (team > 0) {
    const others = players.filter((p) => p.team === team && !who.includes(p)).length
    if (others + who.length > TEAM_SIZE) {
      // plus aucune équipe vide (partie en cours) : chacun choisit la sienne
      return alone && mate && players.filter((p) => p.team === team && p !== target).length < TEAM_SIZE ? players.map((p) => (p === target ? { ...p, team } : p)) : null
    }
  }
  return players.map((p) => (who.includes(p) ? { ...p, team } : p))
}

/** Les deux joueurs de chaque duo, par rang dans la liste. */
export function pairs<T extends Duoable>(players: readonly T[], id: IdOf<T>): [number, number][] {
  const out: [number, number][] = []
  players.forEach((p, i) => {
    const q = partner(players, p, id), j = q ? players.indexOf(q) : -1
    if (j > i) out.push([i, j])
  })
  return out
}

/** Première équipe encore vide (0 = aucune). */
export function emptyTeam(players: readonly Duoable[]): number {
  for (let t = 1; t <= MAX_TEAMS; t++) if (!players.some((p) => p.team === t)) return t
  return 0
}
