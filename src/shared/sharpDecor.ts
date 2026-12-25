// Décor DS net : le décor 3D redessiné à `scale` pixels par pixel du jeu, par pièces carrées posées par-dessus
// l'image habituelle. Ici les réglages et le découpage, sans rien lire.

export interface SharpOptions {
  scale: number // pixels dessinés par pixel du jeu (2 à 8)
  aa: boolean // anticrénelage : dessiné au double puis moyenné
  ground: 0 | 1 | 2 // textures du sol : telles quelles, diagonales adoucies, adoucies fort
}

/** Objet à pièces mobiles dessiné net, découpé à sa pièce : une image par état, rangées en grille. */
export interface SharpMotion<Image = Uint8Array> {
  x: number // coin en pixels du jeu depuis le coin de la pièce
  y: number
  w: number // taille d'une vue, en pixels du jeu
  h: number
  cols: number // vues par ligne de la planche
  steps: [state: number, ticks: number][]
  png: Image
  top: Image | null // ce qui passe devant les personnages
}

export interface SharpImages<Image = Uint8Array> {
  png: Image
  top: Image | null
  motion: SharpMotion<Image>[]
  ms: number // durée du dessin ; 0 : relue du disque
}

// Aperçu des réglages : un morceau de village, image habituelle et pièces nettes par-dessus.
export const PREVIEW_W = 160 // pixels du jeu
export const PREVIEW_H = 120
export interface DecorPreview<Image = Uint8Array> {
  under: Image
  scale: number // des pièces ; 1 : aucune
  pieces: (SharpImages<Image> & { x: number; y: number })[] // coin en pixels du jeu depuis celui de l'aperçu
}

export const SHARP_PIECE = 128 // côté d'une pièce, en pixels du jeu
export const SHARP_TILES = SHARP_PIECE / 16 // et en cases

/** Au-delà de 8, le plus grand diviseur du zoom (pixels de même largeur) ; sinon 8. */
export function sharpScale(zoom: number): number {
  if (zoom <= 8) return zoom
  for (let k = 8; k >= 2; k--) if (zoom % k === 0) return k
  return 8
}

/** Réglages venus d'ailleurs remis dans les bornes ; null : rien à dessiner (échelle 1 ou illisible). */
export function sharpOptions(raw: unknown): SharpOptions | null {
  const o = (raw ?? {}) as Partial<Record<keyof SharpOptions, unknown>>
  const scale = typeof o.scale === 'number' ? Math.round(o.scale) : NaN
  if (!(scale >= 2)) return null
  return { scale: sharpScale(scale), aa: o.aa === true, ground: o.ground === 1 || o.ground === 2 ? o.ground : 0 }
}

export const sharpName = (o: SharpOptions): string => `k${o.scale}-aa${o.aa ? 1 : 0}-s${o.ground}`

/** Nombre de fils de dessin selon le nombre de cœurs. */
export const sharpWorkers = (cores: number): number => Math.max(1, Math.min(3, Math.floor(cores / 2) - 1))

export interface PieceSpot {
  tx: number // coin de la pièce, en cases
  ty: number
}

/** Pièces qui touchent le rectangle (en pixels du jeu), la plus proche du point d'abord. */
export function piecesAround(x: number, y: number, w: number, h: number, near: { x: number; y: number }): PieceSpot[] {
  const out: (PieceSpot & { d: number })[] = []
  for (let py = Math.floor(y / SHARP_PIECE); py * SHARP_PIECE < y + h; py++)
    for (let px = Math.floor(x / SHARP_PIECE); px * SHARP_PIECE < x + w; px++) {
      const d = ((px + 0.5) * SHARP_PIECE - near.x) ** 2 + ((py + 0.5) * SHARP_PIECE - near.y) ** 2
      out.push({ tx: px * SHARP_TILES, ty: py * SHARP_TILES, d })
    }
  return out.sort((a, b) => a.d - b.d).map(({ tx, ty }) => ({ tx, ty }))
}

interface Rect {
  x: number // cases
  y: number
  w: number
  h: number
}
export interface SharpMap {
  group: number
  index: number
  width: number
  height: number
  scenery?: { x: number; y: number; image: { width: number; height: number } }[]
  neighbors?: { group: number; index: number; ox: number; oy: number; width: number; height: number }[]
}
export interface SharpSource {
  group: number
  index: number
  tx: number // coin de la pièce dans les cases de CETTE carte-là
  ty: number
}

const contains = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x + SHARP_TILES <= r.x + r.w && y + SHARP_TILES <= r.y + r.h

/** La carte qui dessine la pièce au coin (x, y) : la voisine qui la couvre (elle est affichée devant), sinon la nôtre. */
export function sharpSource(map: SharpMap, x: number, y: number): SharpSource | null {
  const nb = map.neighbors?.find((n) => contains({ x: n.ox, y: n.oy, w: n.width, h: n.height }, x, y))
  if (nb) return (x - nb.ox) % SHARP_TILES || (y - nb.oy) % SHARP_TILES ? null : { group: nb.group, index: nb.index, tx: x - nb.ox, ty: y - nb.oy }
  const own = contains({ x: 0, y: 0, w: map.width, h: map.height }, x, y) || map.scenery?.some((p) => contains({ x: p.x, y: p.y, w: Math.ceil(p.image.width / 16), h: Math.ceil(p.image.height / 16) }, x, y))
  return own ? { group: map.group, index: map.index, tx: x, ty: y } : null
}
