// Mise en scène des combats DS : où et à quelle taille les monstres apparaissent à l'écran (logique pure).
//
// Sur DS, le terrain est en 3D : les monstres sont des images face à la caméra, posées à un endroit du terrain,
// et leur ombre est la même silhouette couchée au sol. Valeurs lues dans le code de combat de la version Blanche 2
// (caméra au repos, places, échelles) ; contrôle : elles donnent bien x1 pour l'adversaire et x2 pour le joueur.
import { puppetLength, puppetQuads, type Puppet, type PuppetQuad } from './mcss'

type V3 = [number, number, number]
const fx = (n: number): number => n / 4096

const CAM: V3 = [fx(0x6b33), fx(0x6b33), fx(0x114cd)]
const TARGET: V3 = [0, fx(0x299a), 0]
const COT = 0xf97 / 0x399 // demi-angle de vue de 13 degrés
const ASPECT = fx(0x159a)
const DEPTH = 1 / 16 // recul de chaque pièce derrière la précédente
const UNIT = 1 / 16 // un pixel d'image, en unités du terrain

// Places : [côté][emplacement] ; côté 0 = joueur, 1 = adversaire.
export interface Place {
  pos: V3
  scale: number
  cam?: DsCamFrame // autre caméra au repos (combats à trois)
}
const at = (x: number, z: number, scale: number): Place => ({ pos: [fx(x), fx(0x666), fx(z)], scale: fx(scale) })
const SINGLE: [Place, Place] = [at(0x800, 0x7000, 0x1030), at(0x4cd, -0xa000, 0x11bf)]
const DOUBLE: [[Place, Place], [Place, Place]] = [
  [at(-0x1b00, 0x6600, 0x11b8), at(0x2800, 0x7a00, 0xe6a)],
  [at(0x26cd, -0xa600, 0x118e), at(-0x2333, -0xb900, 0x1320)]
]
// Blanc 2, combats à trois : même caméra, autres places et tailles (rotatif : devant, puis les deux en retrait).
const TRIPLE: [Place[], Place[]] = [
  [at(-0x4000, 0x7000, 0x11f0), at(0xc00, 0x4c00, 0x1270), at(0x5300, 0x6300, 0xec4)],
  [at(0x4800, -0xc000, 0x11f0), at(0xbcd, -0x9000, 0x110e), at(-0x4633, -0xc000, 0x13f0)]
]
const ROTATION: [Place[], Place[]] = [
  [at(0, 0x7000, 0x1040), at(-0x454c, 0xe801, 0xd80), at(0x454a, 0xe801, 0xc00)],
  [at(0, -0x8000, 0x109c), at(0x454a, -0xf801, 0x1440), at(-0x454c, -0xf801, 0x1610)]
]
/** Simple (false), double (true), triple ou rotatif. */
export type DsShape = boolean | 'triple' | 'rotation'
export const dsPlace = (side: 0 | 1, slot: 0 | 1 | 2, shape: DsShape): Place => {
  if (shape === 'triple' || shape === 'rotation') {
    const p = (shape === 'triple' ? TRIPLE : ROTATION)[side][slot]
    return { ...p, scale: p.scale * SHAPE_SPRITE[side], cam: dsShapeCam(shape) }
  }
  return shape ? DOUBLE[side][slot as 0 | 1] : SINGLE[side]
}

// La caméra ordinaire laisse des monstres hors de l'écran à trois : au repos on prend des vues que le jeu a en
// réserve, lues telles quelles dans le module de combat de la ROM (vue large en triple, vue du banc en rotatif).
const SHAPE_CAMS = { triple: [[8.7, 7.7, 23.8], [2, 3.6, 6.5]], rotation: [[6.7, 7.7, 30.8], [0, 3.6, 13.5]] } as const
// En prenant ces vues le jeu rétrécit aussi les images (joueur, adversaire).
const SHAPE_SPRITE = [0xa66 / 4096, 0xb9a / 4096]
let shapeCams: { triple: DsCamFrame; rotation: DsCamFrame } | null = null
export function dsShapeCam(shape: DsShape): DsCamFrame | undefined {
  if (shape !== 'triple' && shape !== 'rotation') return undefined
  const cam = (k: 'triple' | 'rotation'): DsCamFrame => dsCamFrame([...SHAPE_CAMS[k][0]], [...SHAPE_CAMS[k][1]])
  shapeCams ??= { triple: cam('triple'), rotation: cam('rotation') }
  return shapeCams[shape]
}

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}
const F = unit([TARGET[0] - CAM[0], TARGET[1] - CAM[1], TARGET[2] - CAM[2]])
const R = unit(cross(F, [0, 1, 0]))
const U = cross(R, F)
const KX = (128 * COT) / ASPECT
const KY = 96 * COT

// Point du terrain -> [x, y, profondeur] dans le repère de la caméra.
const view = (p: V3): V3 => {
  const d: V3 = [p[0] - CAM[0], p[1] - CAM[1], p[2] - CAM[2]]
  return [dot(d, R), dot(d, U), dot(d, F)]
}

/** Écran DS (256x192) : pixel où se trouve le sol sous le monstre. */
export function dsGround(p: Place): { x: number; y: number } {
  const [x, y, z] = dsViewPoint(p.pos, p.cam)
  return { x: 128 + (KX * x) / z, y: 96 - (KY * y) / z }
}

// L'écran DS fait 256x192 ; notre champ de bataille (au-dessus de la boîte de texte) 240x112. L'adversaire est réduit
// comme le haut de l'écran DS, boîte de texte ôtée (144 lignes). Le joueur occupe sur DS l'écran entier, jusqu'en bas :
// on le réduit d'autant (192 lignes), sinon il monte jusque derrière le cadre de PV de l'adversaire.
const SCENE_SCALE: readonly [number, number] = [112 / 192, 112 / 144]

/** Caméra de combat au repos : œil, cible, cotangente du demi-angle vertical, largeur / hauteur. */
export const DS_CAMERA = { eye: CAM, target: TARGET, cot: COT, aspect: ASPECT } as const

/** Repère d'une caméra (œil, axes droite / haut / avant) et échelles en pixels DS ; la cible pourra bouger. */
export interface DsCamFrame {
  eye: V3
  r: V3
  u: V3
  f: V3
  kx: number
  ky: number
}
export function dsCamFrame(eye: V3 = CAM, target: V3 = TARGET): DsCamFrame {
  const f = unit([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]])
  const r = unit(cross(f, [0, 1, 0]))
  return { eye, r, u: cross(r, f), f, kx: KX, ky: KY }
}
/** Point du terrain -> [x, y, profondeur] vu par la caméra au repos, ou par la caméra `c` (caméra mobile). */
export function dsViewPoint(p: V3, c?: DsCamFrame): V3 {
  if (!c) return view(p)
  const d: V3 = [p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]]
  return [dot(d, c.r), dot(d, c.u), dot(d, c.f)]
}
/** Pixel de l'écran DS d'un point vu par la caméra (x, y, profondeur). */
export const dsScreen = (v: V3): { x: number; y: number } => ({ x: 128 + (KX * v[0]) / v[2], y: 96 - (KY * v[1]) / v[2] })

// Le terrain 3D suit la même réduction que les monstres : celle de l'adversaire au fond, celle du joueur devant,
// et entre les deux un passage progressif selon la profondeur du point (z du terrain).
const Z_FOE = fx(-0xa000)
const Z_PLAYER = fx(0x6000)
/** Réduction verticale écran DS -> scène 240x112 d'un point du terrain de profondeur z. */
export function dsSceneYScale(z: number): number {
  const t = Math.min(1, Math.max(0, (z - Z_FOE) / (Z_PLAYER - Z_FOE)))
  return SCENE_SCALE[1] + (SCENE_SCALE[0] - SCENE_SCALE[1]) * t
}
export const DS_SCENE_WARP = { zFoe: Z_FOE, zPlayer: Z_PLAYER, foe: SCENE_SCALE[1], player: SCENE_SCALE[0] } as const

/** Sol d'un monstre dans la scène de combat 240x112. */
export function dsSceneGround(side: 0 | 1, slot: 0 | 1 | 2, doubles: DsShape): { x: number; y: number } {
  const g = dsGround(dsPlace(side, slot, doubles))
  return { x: (g.x * 240) / 256, y: side === 0 ? 112 + (g.y - 192) * SCENE_SCALE[0] : g.y * SCENE_SCALE[1] }
}

export type Affine = [number, number, number, number, number, number]

/** Matrice (façon setTransform) d'une pièce, en pixels DS autour du sol du monstre. */
export function dsQuadMatrix(p: Place, q: PuppetQuad): Affine {
  const [x, y, z0] = dsViewPoint(p.pos, p.cam)
  const z = z0 + q.z * DEPTH
  const kx = (KX * UNIT * p.scale) / z
  const ky = (KY * UNIT * p.scale) / z
  const [a, b, c, d, e, f] = q.m
  return [a * kx, b * ky, c * kx, d * ky, e * kx + KX * x * (1 / z - 1 / z0), f * ky - KY * y * (1 / z - 1 / z0)]
}

/** Réglage d'ombre d'un monstre : décalage au sol et rotation (65536 = un tour) ; null = pas d'ombre. */
export interface DsShadow {
  x: number
  z: number
  rot: number
}
export const DS_SHADOW: DsShadow = { x: -0.25, z: -0.375, rot: 0xf800 }
export const SHADOW_ALPHA = 15 / 31
const TILT = (0xc400 / 65536) * 2 * Math.PI

export type Homography = [number, number, number, number, number, number, number, number, number]

/** Ombre d'une pièce : (u, v, 1) de la feuille -> (x·w, y·w, w), en pixels DS autour du sol du monstre. */
export function dsShadowMatrix(p: Place, s: DsShadow, q: PuppetQuad): Homography {
  const g = dsGround(p)
  const r = (s.rot / 65536) * 2 * Math.PI
  const k = UNIT * p.scale
  const o = dsViewPoint([p.pos[0] + s.x, p.pos[1], p.pos[2] + s.z], p.cam)
  // image (x à droite, y vers le bas) -> terrain : rotation dans le plan, puis plan couché vers l'arrière
  const dir = (x: number, y: number): V3 => {
    const px = k * (x * Math.cos(r) - y * Math.sin(r))
    const py = k * (-x * Math.sin(r) - y * Math.cos(r))
    const d: V3 = [px, py * Math.cos(TILT), py * Math.sin(TILT)]
    return [dot(d, p.cam?.r ?? R), dot(d, p.cam?.u ?? U), dot(d, p.cam?.f ?? F)]
  }
  const [a, b, c, d, e, f] = q.m
  const cols = [dir(a, b), dir(c, d), dir(e, f).map((v, i) => v + o[i]) as V3]
  const row = (fn: (v: V3) => number): [number, number, number] => [fn(cols[0]), fn(cols[1]), fn(cols[2])]
  return [...row((v) => KX * v[0] + (128 - g.x) * v[2]), ...row((v) => -KY * v[1] + (96 - g.y) * v[2]), ...row((v) => v[2])]
}

export function invert3(m: Homography): Homography | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = f * g - d * i
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!det) return null
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det) as Homography
}

/**
 * Remplit `mask` (largeur w, hauteur h, 1 pixel DS = `k` points, origine = sol du monstre en (ox, oy)) avec l'ombre
 * des pièces. Le jeu ne cumule pas les ombres des pièces : c'est une seule silhouette.
 */
export function rasterShadow(
  mask: Uint8Array, w: number, h: number, k: number, ox: number, oy: number,
  p: Place, s: DsShadow, quads: PuppetQuad[], opaque: (sx: number, sy: number) => boolean,
): void {
  for (const q of quads) {
    const m = dsShadowMatrix(p, s, q)
    const inv = invert3(m)
    if (!inv) continue
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [u, v] of [[0, 0], [q.sw, 0], [0, q.sh], [q.sw, q.sh]]) {
      const d = m[6] * u + m[7] * v + m[8]
      const x = ((m[0] * u + m[1] * v + m[2]) / d) * k + ox
      const y = ((m[3] * u + m[4] * v + m[5]) / d) * k + oy
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, Math.ceil(x1)); x++) {
        if (mask[y * w + x]) continue
        const X = (x + 0.5 - ox) / k
        const Y = (y + 0.5 - oy) / k
        const d = inv[6] * X + inv[7] * Y + inv[8]
        const u = (inv[0] * X + inv[1] * Y + inv[2]) / d
        const v = (inv[3] * X + inv[4] * Y + inv[5]) / d
        if (u < 0 || v < 0 || u >= q.sw || v >= q.sh || !opaque(q.sx + Math.floor(u), q.sy + Math.floor(v))) continue
        mask[y * w + x] = 1
      }
  }
}

/** Taille d'un pixel de l'image du monstre, en pixels de l'écran DS. */
export function dsArtScale(p: Place): number {
  return (KX * UNIT * p.scale) / dsViewPoint(p.pos, p.cam)[2]
}

/** La même, en pixels de la scène 240x112. */
export const dsSceneScale = (side: 0 | 1, slot: 0 | 1 | 2, doubles: DsShape): number => dsArtScale(dsPlace(side, slot, doubles)) * SCENE_SCALE[side]

export interface DsBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Zone (pixels DS autour du sol) où passent le monstre et son ombre pendant toute l'animation. */
export function dsBounds(puppet: Puppet, p: Place, shadow: DsShadow | null): DsBox {
  const b: DsBox = { x0: 0, y0: 0, x1: 0, y1: 0 }
  const grow = (x: number, y: number): void => {
    b.x0 = Math.min(b.x0, x)
    b.x1 = Math.max(b.x1, x)
    b.y0 = Math.min(b.y0, y)
    b.y1 = Math.max(b.y1, y)
  }
  const add = (quads: PuppetQuad[]): void => {
    for (const q of quads) {
      const m = dsQuadMatrix(p, q)
      const s = shadow ? dsShadowMatrix(p, shadow, q) : null
      for (const [u, v] of [[0, 0], [q.sw, 0], [0, q.sh], [q.sw, q.sh]]) {
        grow(m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5])
        if (!s) continue
        const d = s[6] * u + s[7] * v + s[8]
        grow((s[0] * u + s[1] * v + s[2]) / d, (s[3] * u + s[4] * v + s[5]) / d)
      }
    }
  }
  const len = Math.max(1, puppetLength(puppet))
  const step = Math.max(1, Math.floor(len / 90))
  for (let t = 0; t < len; t += step) add(puppetQuads(puppet, t))
  if (puppet.rest) for (let r = 0; r <= 64; r += 4) add(puppetQuads(puppet, 0, { rest: r }))
  return { x0: Math.floor(b.x0) - 2, y0: Math.floor(b.y0) - 2, x1: Math.ceil(b.x1) + 2, y1: Math.ceil(b.y1) + 2 }
}
