// Piste cyclable de Platine : tant que la carte affichée l'a demandé, on ne descend pas de vélo. Oublié à chaque carte.
import { SINNOH_FORCE_BIKE_GATE, SINNOH_ON_CYCLING_ROAD } from '@shared/sinnohFlags'

let road = false
let text: string | null = null // refus de la ROM

export function setDsRoad(on: boolean, refusal: string): void {
  road ||= on
  text = refusal
}

export const onDsRoad = (): boolean => road

/** Le joueur est-il sur le tablier de la piste (et pas dessous) ? `elev` = sa hauteur ; 0 sur un pont = partie reprise là. */
export function onRoadTile(map: { width: number; elevations?: number[]; bikeRoad?: number[] }, x: number, y: number, elev: number): boolean {
  const i = y * map.width + x
  if (!map.bikeRoad?.[i]) return false
  return map.elevations?.[i] !== 15 || elev === 4 || (elev === 0 && road)
}
export const dsRoadText = (): string | null => text

/** Carte chargée : `changed` = on vient d'une autre carte (porte, Vol, défaite), la ROM éteint alors les deux drapeaux. */
export function dsRoadArrive(state: { flags: number[] }, changed: boolean): void {
  road = false
  if (changed) state.flags = state.flags.filter((f) => f !== SINNOH_ON_CYCLING_ROAD && f !== SINNOH_FORCE_BIKE_GATE)
}

/** HeartGold : le portillon rend le droit de descendre sans changer de carte. */
export function clearDsRoad(): void {
  road = false
}
