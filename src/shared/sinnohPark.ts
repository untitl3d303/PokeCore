// Parc de l'Amitié (Platine) : règles de l'épreuve, sans rien lire. Nombres supposés (décompilation, pas la ROM).

/** Une espèce dans la table de la ROM : zone à terre ou dans l'eau (0 = aucune), points, rareté. */
export interface ParkSpecies { land: number; water: number; points: number; rarity: number }

/** Épreuve : prises dans l'ordre, pas avant la prochaine rencontre, temps de jeu au départ, durée une fois finie. */
export interface ParkShow { order: string[]; steps: number; start: number; done?: number }

export const PARK_BALLS = 6
const NONE_WEIGHT = 20
const TIME_LIMIT = 1000

export const parkSteps = (rng: () => number): number => 5 + Math.floor(rng() * 10)

/** Zones 1 à 4 à terre (nord-ouest, nord-est, sud-ouest, sud-est), 5 à 8 dans l'eau. */
export const speciesArea = (s: ParkSpecies): number => (s.land ? s.land : 4 + s.water)
export const tileArea = (x: number, y: number, water: boolean): number => 1 + (x < 32 ? 0 : 1) + (y < 32 ? 0 : 2) + (water ? 4 : 0)

/** Qui sort dans cette zone, parmi ceux pas encore pris ; null = personne. */
export function parkPick(left: { uid: string; area: number; rarity: number }[], area: number, rng: () => number): string | null {
  const here = left.filter((m) => m.area === area)
  const total = here.reduce((n, m) => n + m.rarity, 0)
  if (!total) return null
  let roll = Math.floor(rng() * (total + NONE_WEIGHT)) - NONE_WEIGHT
  if (roll < 0) return null
  for (const m of here) if ((roll -= m.rarity) < 0) return m.uid
  return null
}

/** Points : prises, temps, types (+200 par prise sans type commun avec la précédente, +50 par type différent). */
export function parkScore(points: number[], typesInOrder: string[][], seconds: number): [number, number, number, number] {
  const catching = points.reduce((n, p) => n + p, 0)
  const time = seconds < TIME_LIMIT ? (TIME_LIMIT - seconds) * 2 : 0
  const fresh = typesInOrder.filter((t, i) => i > 0 && !t.some((x) => typesInOrder[i - 1].includes(x))).length
  const types = fresh * 200 + new Set(typesInOrder.flat()).size * 50
  return [catching, time, types, catching + time + types]
}
