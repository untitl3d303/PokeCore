// Assemblage d'un combat : le sol (G), le décor autour (N), le lointain (F), les objets animés (B) et le ciel.
// Le regroupement par nom de lieu est prouvé par les rendus ; le lointain des lieux sans F et la liste des lieux
// en plein air sans décor autour sont à nous.
import type { StageInfo } from './stageTypes'
import type { Vec3 } from './types'

/** lointain donné aux lieux de plein air qui n'en ont pas : l'île à la montagne verte (supposé) */
export const DEFAULT_FAR = 'btl_F_f0i1'
/** lieux sans décor autour mais à ciel ouvert (vus aux rendus : fond vide sans ciel) */
const OPEN = ['eg_0', 'road', 'sea', 'mz_k', 'roa2', 'basi', 'eg_k', 'pf_sekiei', 'pf_bridge', 'pf_miare', 'm_r01']

export interface StageLayers {
  /** ordre de dessin, du plus loin au plus proche ; numéros d'entrée */
  layers: number[]
  /** dessiner le ciel derrière */
  sky: boolean
}

export function stageLayers(list: StageInfo[], id: number): StageLayers {
  const ground = list.find((s) => s.id === id)
  if (!ground) throw new Error(`terrain ${id} absent`)
  const mate = (variant: StageInfo['variant']): StageInfo | undefined => list.find((s) => s.place === ground.place && s.variant === variant)
  const near = mate('N')
  const own = mate('F')
  const sky = !!near || !!own || OPEN.includes(ground.place)
  const far = own ?? (sky ? list.find((s) => s.name === DEFAULT_FAR) : undefined)
  // un identifiant qui n'est pas un sol se dessine seul
  if (ground.variant !== 'G') return { layers: [id], sky: false }
  return { layers: [far, near, ground, mate('B')].flatMap((s) => (s ? [s.id] : [])), sky }
}

/** image (sur 480) du cycle du ciel : 0 minuit, 240 midi */
export const SKY_NOON = 240
export const SKY_NIGHT = 0

/** Places des {#Mon} sur le sol (y = 0), à nous : mesurées sur la taille des modèles (Pikachu 51, Dracaufeu 171). */
export const PLACES: Record<'single' | 'double', { near: Vec3[]; far: Vec3[] }> = {
  single: { near: [[-70, 0, 180]], far: [[70, 0, -200]] },
  double: { near: [[-230, 0, 200], [80, 0, 230]], far: [[230, 0, -240], [-80, 0, -270]] }
}

/** Les {#Mon} du joueur regardent vers le fond (demi-tour), ceux d'en face vers la caméra. */
export const FACING = { near: Math.PI, far: 0 }

/** Plans de caméra de combat (à nous) ; `fov` vertical en degrés. */
export const CAMERA: Record<'single' | 'double', { eye: Vec3; target: Vec3; fov: number }> = {
  single: { eye: [90, 210, 640], target: [-5, 75, -60], fov: 45 },
  double: { eye: [150, 340, 900], target: [-10, 60, -60], fov: 45 }
}
