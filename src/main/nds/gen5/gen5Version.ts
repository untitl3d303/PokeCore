// Lieux propres à la version blanche : la table des zones et la grande matrice sont communes aux deux versions, et le
// jeu échange ces numéros au vol (couples présents dans le code de la ROM, contrôlés par le test).
import type { Gen5Zone } from './gen5Zones'

/** [zone de la version noire, zone qui la remplace en version blanche] */
export const WHITE_ZONES: readonly (readonly [number, number])[] = [
  [0, 424], // Ville Noire, Forêt Blanche
  [294, 295], // leurs postes de garde
  [326, 551] // Route 4
]
const DESERT = 157 // Désert Délassant : en version blanche, le décor de sa Route 4

/** Une carte d'étage (unysFloors) porte le numéro de sa zone plus autant de fois ceci. */
export const ZONE_FLOOR = 1024
export const realZone = (zone: number): number => (zone < ZONE_FLOOR * 4 ? zone % ZONE_FLOOR : zone)

export const whiteZone = (zone: number): number => WHITE_ZONES.find(([black]) => black === realZone(zone))?.[1] ?? realZone(zone)

/** Décor (printemps) d'une zone, tel que la version blanche le charge. */
export const whiteArea = (zones: Gen5Zone[], zone: number): number | undefined =>
  zones[zone === DESERT ? WHITE_ZONES[2][1] : whiteZone(zone)]?.area

export const FROZEN = 3 // condition des remplacements de matrice : Janusia prise dans la glace
/** [décor, celui qui le remplace] tant que la ville est gelée ; le premier couple est celui de la version noire. */
export const FROZEN_AREAS: readonly (readonly [number, number])[] = [[50, 266], [50, 270], [54, 266]]
export const frozenArea = (area: number): number => FROZEN_AREAS.slice(1).find(([from]) => from === area)?.[1] ?? area
