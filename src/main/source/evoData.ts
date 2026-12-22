// Ce que les évolutions de Sinnoh demandent à la ROM Platine, et le lieu où se trouve le joueur.
// Sans dépendance lourde : posé par source/platine, lu par evolve (qui reste synchrone).
import { sinnohZone } from '@shared/sinnoh'
import type { Gen4EvoMethod, Gen4Evolution } from '../nds/gen4/gen4LevelMoves'
import { isSinnoh } from '../sinnohPlay'

export interface SinnohEvoData {
  table: Gen4Evolution[][] // indice = numéro national
  places: Map<number, Gen4EvoMethod> // zone -> champ magnétique, rocher mousse, rocher glacé
}

let data: SinnohEvoData | null = null
let noted: number | null = null

export function setSinnohEvoData(d: SinnohEvoData): void {
  data = d
}
export const sinnohEvoData = (): SinnohEvoData | null => (isSinnoh() ? data : null)

/** Carte où se déroule la suite (début d'un combat) : la position sauvegardée peut dater. null = l'oublier. */
export function noteEvoPlace(at: { group: number; index: number } | null): void {
  noted = at ? sinnohZone(at.group, at.index) : null
}

/** Méthode de lieu là où est le joueur (position notée, sinon sauvegardée). */
export function placeMethod(saved?: { group: number; index: number }): Gen4EvoMethod | undefined {
  const zone = noted ?? (saved ? sinnohZone(saved.group, saved.index) : null)
  return zone === null ? undefined : sinnohEvoData()?.places.get(zone)
}
