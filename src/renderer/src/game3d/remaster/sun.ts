// Les lumières des terrains refaits (à nous) : heure du jour et lieux couverts.

export interface Light {
  /** couleur du soleil, du ciel et du rebond du sol */
  ls: number[]
  lh: number[]
  lb: number[]
  /** direction vers le soleil */
  s: number[]
  ombre: number
  brume: number
}

export const norme = (v: number[]): number[] => {
  const l = Math.hypot(...v) || 1
  return v.map((x) => x / l)
}

export const LUMS: Record<'jour' | 'bois' | 'int' | 'grotte', Light> = {
  jour: { ls: [0.98, 0.862, 0.608], lh: [0.37, 0.474, 0.636], lb: [0.311, 0.296, 0.222], s: norme([-0.55, 0.66, 0.42]), ombre: 1, brume: 1 },
  bois: { ls: [0.42, 0.39, 0.28], lh: [0.66, 0.74, 0.74], lb: [0.44, 0.44, 0.36], s: norme([-0.4, 0.8, 0.45]), ombre: 0, brume: 0 },
  int: { ls: [0.46, 0.45, 0.43], lh: [0.58, 0.59, 0.61], lb: [0.46, 0.45, 0.44], s: norme([-0.25, 0.85, 0.46]), ombre: 0, brume: 0 },
  grotte: { ls: [0.52, 0.53, 0.55], lh: [0.52, 0.55, 0.6], lb: [0.36, 0.36, 0.4], s: norme([-0.4, 0.78, 0.48]), ombre: 0, brume: 0 }
}

export const SHADOW_MAP = 4096

/** matrice de la vue depuis le soleil, sur l'arène */
export function sunMatrix(s: number[]): Float32Array {
  const x = norme([s[2], 0, -s[0]])
  const y = [s[1] * x[2] - s[2] * x[1], s[2] * x[0] - s[0] * x[2], s[0] * x[1] - s[1] * x[0]]
  const rx = 2000, ry = 1700, rz = 3000, c = [0, 250, -100]
  const d = (a: number[]): number => a[0] * c[0] + a[1] * c[1] + a[2] * c[2]
  return new Float32Array([x[0] / rx, y[0] / ry, -s[0] / rz, 0, x[1] / rx, y[1] / ry, -s[1] / rz, 0, x[2] / rx, y[2] / ry, -s[2] / rz, 0, -d(x) / rx, -d(y) / ry, d(s) / rz, 1])
}
