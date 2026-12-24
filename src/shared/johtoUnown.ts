// Les {#Mon} à 28 formes des Ruines d'Alpha (numéro 201) : formes permises, tirage, formes déjà vues.
// La forme est la lettre de l'individu, comme dans tous les jeux (voir unown.ts).
import type { SaveData, StoredMon } from './mon'
import { letterOf } from './unown'

/** Lettres ouvertes par chacun des quatre puzzles, dans l'ordre de leurs drapeaux (A-J, R-V, K-Q, W-Z). */
export const PUZZLE_LETTERS: [number, number][] = [[0, 9], [17, 21], [10, 16], [22, 25]]
/** La salle des formes « ! » et « ? » (zone D24R0217). */
export const UNOWN_MARK_ZONE = 491

const isUnown = (species: string): boolean => species.toLowerCase().startsWith('unown')

export function unownPool(solved: boolean[]): number[] {
  return PUZZLE_LETTERS.flatMap(([from, to], i) => (solved[i] ? Array.from({ length: to - from + 1 }, (_, k) => from + k) : []))
}

/**
 * Forme d'une rencontre ; null = aucun puzzle résolu, pas de rencontre. `radio` (air des ruines à la radio) donne
 * une chance sur deux de tirer parmi les formes pas encore vues.
 */
export function rollUnown(solved: boolean[], seen: number[], o: { marks?: boolean; radio?: boolean } = {}, rnd: () => number = Math.random): number | null {
  const pool = unownPool(solved)
  if (!pool.length) return null
  const pick = (list: number[]): number => list[Math.floor(rnd() * list.length)]
  if (o.marks) return pick([26, 27])
  const fresh = pool.filter((f) => !seen.includes(f))
  return pick(o.radio && fresh.length && rnd() < 0.5 ? fresh : pool)
}

/** Note la forme rencontrée ou obtenue (parties de Johto seulement : champ facultatif du {#Dex}). */
export function noteUnown(save: SaveData, mon: Pick<StoredMon, 'species' | 'uid' | 'letter'>): void {
  if (save.region !== 'johto' || !isUnown(mon.species)) return
  const list = (save.dex.unown ??= [])
  const form = letterOf(mon)
  if (!list.includes(form)) list.push(form)
}

/** Formes connues : celles notées, plus celles gardées. */
export function knownUnown(save: SaveData): number[] {
  const own = [...save.party, ...save.pc.boxes.flat()]
    .filter((m): m is StoredMon => !!m && m.egg === undefined && isUnown(m.species))
    .map(letterOf)
  return [...new Set([...(save.dex.unown ?? []), ...own])]
}

/** Les 26 lettres sont-elles toutes connues ? (« ! » et « ? » ne comptent pas) */
export const allLetters = (forms: number[]): boolean => forms.filter((f) => f < 26).length === 26
