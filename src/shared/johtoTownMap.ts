// Géométrie de l'écran de carte : celle de Sinnoh, ou celle de Johto quand les données portent `geo`
// (une case de la grande matrice = un carré de l'image, à partir de son coin).
import { MAP_SIZE, MAP_STEP, clampCell, mapCell, mapPixel, type SinnohTownData } from './sinnohTownMap'

export const JOHTO_MAP_STEP = 8

export interface MapGeo {
  size: { w: number; h: number }
  step: number
  pixel: (x: number, z: number) => { x: number; y: number } // milieu de la case
  cell: (px: number, py: number) => { x: number; z: number }
  clamp: (x: number, z: number) => { x: number; z: number }
}

const SINNOH: MapGeo = { size: MAP_SIZE, step: MAP_STEP, pixel: mapPixel, cell: mapCell, clamp: clampCell }

export function mapGeo(data: Pick<SinnohTownData, 'geo'>): MapGeo {
  const geo = data.geo
  if (!geo) return SINNOH
  const s = JOHTO_MAP_STEP
  const within = (v: number, size: number): number => Math.min(size / s - 1, Math.max(0, v))
  return {
    size: geo,
    step: s,
    pixel: (x, z) => ({ x: (x + 0.5) * s, y: (z + 0.5) * s }),
    cell: (px, py) => ({ x: Math.floor(px / s), z: Math.floor(py / s) }),
    clamp: (x, z) => ({ x: within(x, geo.w), z: within(z, geo.h) })
  }
}
