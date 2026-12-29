// Les calculs confiés au fil à part (tous purs).
import { FABRIQUE, type Couche } from './detailSurfaces'
import { feuillage } from './foliage'
import { bosseler, normales } from './geometry'
import { bruits } from './noise'
import { affine, controle, rocher, semisSol, touffesDesCartes } from './sowing'

export const JOBS = {
  layer: (name: Couche): Uint8Array => FABRIQUE[name](),
  noise: (): Uint8Array => bruits(),
  foliage: feuillage,
  bumps: bosseler,
  normals: normales,
  tufts: touffesDesCartes,
  sow: semisSol,
  rock: rocher,
  control: controle,
  affine
}
export type Job = keyof typeof JOBS
