// Ambiances de terrain de Platine : brouillard matériel de la DS (selon la profondeur) et voile d'image par-dessus.
// La profondeur d'un point dépend de sa distance au nord ou au sud du joueur, et de sa hauteur : un arbre, plus proche
// de la caméra que le sol à ses pieds, sort du brouillard.

/** Réglage de caméra lu dans la ROM (distances en unités du monde : 16 = une case). */
export interface DsFieldCamera {
  distance: number
  pitch: number // radians, vers le bas
  fov: number // demi-angle vertical, radians
  ortho: boolean
  near: number
  far: number
}

export interface DsFog {
  cam: DsFieldCamera
  offset: number
  slope: number
  color: [number, number, number] // 0 à 1
}

export interface DsAmbience {
  when?: number // montrée seulement si la météo affichée est celle-ci (brouillard : Anti-Brume l'enlève)
  fog?: DsFog
  veil?: {
    png: string // 256 px de large
    w: number
    h: number
    alpha: number // 0 à 1
    behind?: boolean // derrière le décor : visible dans les vides seulement
    drift?: boolean // taches de lumière de la forêt : suivent le décor
  }
}

/** Profondeur (le long du regard) d'un point situé `north` unités au nord du joueur et `rise` au-dessus de ses pieds. */
export const viewDepth = (cam: DsFieldCamera, north: number, rise = 0): number => cam.distance + north * Math.cos(cam.pitch) - rise * Math.sin(cam.pitch)

/** Valeur du tampon Z de la DS (15 bits, celle que compare le brouillard). */
export function zBuffer(cam: DsFieldCamera, d: number): number {
  const { near: n, far: f } = cam
  const ndc = cam.ortho ? (2 * d - f - n) / (f - n) : (f + n) / (f - n) - (2 * f * n) / ((f - n) * d)
  return Math.max(0, Math.min(0x7fff, ndc * 0x4000 + 0x3fff))
}

/** Densité (0 à 1) à une profondeur : table finale du jeu i × 4, paliers de 0x400 >> pente à partir du décalage. */
export function fogAlpha(z: number, offset: number, slope: number): number {
  const t = Math.min(31, Math.max(0, (z - offset) / (0x400 >> slope) - 1))
  return (t * 4) / 128
}

// Les panneaux des personnages sont dessinés 4 unités plus près que leur place (la matrice de projection est décalée).
const NEARER = 4
/** Densité (0 à 1) sur un personnage, la même sur toute son image. */
export function spriteFog({ cam, offset, slope }: DsFog, north: number, rise: number): number {
  const d = viewDepth(cam, north, rise)
  const span = cam.far - cam.near
  const pull = NEARER * 0x4000 * (cam.ortho ? 2 / span : (cam.far + cam.near) / span / d)
  return fogAlpha(zBuffer(cam, d) - pull, offset, slope)
}

// Relief d'une pièce de carte, une image : rouge et vert = hauteur (0 : rien de dessiné, donc pas de brouillard),
// bleu = part du pixel qui passe devant les personnages.
export const DS_LIFT = 0.6 // un point haut de h est dessiné 0,6 h plus haut dans l'image
export const RELIEF_ZERO = 1024
export const RELIEF_UNIT = 16
export const packHeight = (h: number): number => Math.max(1, Math.min(0xffff, Math.round((h + RELIEF_ZERO) * RELIEF_UNIT)))

/** Bande de sol que montre l'écran DS : px au nord (haut) et au sud (bas, négatif) du joueur. */
export function screenExtent(cam: DsFieldCamera): { top: number; bottom: number } {
  if (cam.ortho) {
    const half = (cam.distance * Math.tan(cam.fov)) / Math.sin(cam.pitch)
    return { top: half, bottom: -half }
  }
  const at = (s: number): number => (cam.distance / (1 - (s * Math.tan(cam.fov)) / Math.tan(cam.pitch)) - cam.distance) / Math.cos(cam.pitch)
  return { top: at(1), bottom: at(-1) }
}
