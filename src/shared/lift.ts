// Relief des cartes vues de dessus : les personnages sont AFFICHÉS plus haut de `lift` pixels selon la case
// (liftOver pour qui passe au-dessus d'un pont). La position logique (cases, tri, réseau) ne change jamais.
import { overTopLayer } from './elevation'
import { ownsCell, pickNeighbor, type Frame, type PlacedFrame } from './mapFrame'

const TILE = 16

export interface LiftMap extends Frame {
  lift?: number[]
  liftOver?: number[]
}
export type LiftNeighbor = LiftMap & PlacedFrame

export function hasLift(map: LiftMap, neighbors: readonly LiftNeighbor[] = []): boolean {
  return [map, ...neighbors].some((m) => !!m.lift || !!m.liftOver)
}

const read = (m: LiftMap, x: number, y: number, elev: number): number => {
  const i = y * m.width + x
  return (overTopLayer(elev) ? m.liftOver?.[i] : undefined) ?? m.lift?.[i] ?? 0
}

// Décalage d'une case (repère de la carte affichée) : la sienne, sinon celle de la voisine qui la possède,
// sinon la case du cadre la plus proche (personne au-delà).
export function cellLift(map: LiftMap, neighbors: readonly LiftNeighbor[], x: number, y: number, elev: number): number {
  if (ownsCell(map, x, y)) return read(map, x, y, elev)
  const hit = pickNeighbor(neighbors, x, y)
  if (hit) return read(hit.nb, hit.lx, hit.ly, elev)
  const cx = Math.min(map.width - 1, Math.max(0, x))
  const cy = Math.min(map.height - 1, Math.max(0, y))
  return read(map, cx, cy, elev)
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

// Décalage sous des pieds en pixels (milieu bas d'une case = cette case), interpolé entre les cases voisines.
export function liftAtFeet(map: LiftMap, neighbors: readonly LiftNeighbor[], px: number, py: number, elev: number): number {
  const fx = (px - TILE / 2) / TILE
  const fy = (py - TILE) / TILE
  const x = Math.floor(fx)
  const y = Math.floor(fy)
  const tx = fx - x
  const ty = fy - y
  const row = (cy: number): number => {
    const a = cellLift(map, neighbors, x, cy, elev)
    return tx === 0 ? a : mix(a, cellLift(map, neighbors, x + 1, cy, elev), tx)
  }
  return ty === 0 ? row(y) : mix(row(y), row(y + 1), ty)
}

// Décalage pendant un pas (ou un saut de rebord) : de la case de départ à celle d'arrivée, p de 0 à 1.
export function liftAlong(map: LiftMap, neighbors: readonly LiftNeighbor[], from: { x: number; y: number }, to: { x: number; y: number }, p: number, elev: number): number {
  const a = liftAtFeet(map, neighbors, from.x, from.y, elev)
  const b = liftAtFeet(map, neighbors, to.x, to.y, elev)
  return Math.round(mix(a, b, Math.min(1, Math.max(0, p))))
}
