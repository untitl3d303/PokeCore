// Équipes coop (mode Équipes) : couleurs, noms et « allié ou pas ».
import { trList } from '../trLazy'
export const MAX_TEAMS = 4
export const TEAM_SIZE = 2
export const TEAM_COLORS = ['', '#f87171', '#60a5fa', '#4ade80', '#facc15']
export const TEAM_NAMES = trList(['', 'Rouge', 'Bleue', 'Verte', 'Jaune'], ['', 'Red', 'Blue', 'Green', 'Yellow'])

export type TeamMap = Record<string, number> // nom en minuscules -> équipe 1-4

const key = (n: string): string => n.toLocaleLowerCase('fr')

export function teamOf(teams: TeamMap | undefined, name: string): number {
  return teams?.[key(name)] ?? 0
}

// Deux joueurs sont alliés s'ils sont dans la même équipe (équipe 0 = sans équipe : allié de personne).
export function allies(teams: TeamMap | undefined, a: string, b: string): boolean {
  const ta = teamOf(teams, a)
  return ta > 0 && ta === teamOf(teams, b)
}
