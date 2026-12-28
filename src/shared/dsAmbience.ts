// Ambiances de terrain de Platine : brouillard matériel de la DS (selon la profondeur) et voile d'image par-dessus.
// La DS voit un sol plat d'une caméra fixe : la profondeur ne dépend que de la distance au nord ou au sud du joueur.

/** Réglage de caméra lu dans la ROM (distances en unités du monde : 16 = une case). */
export interface DsFieldCamera {
  distance: number
  pitch: number // radians, vers le bas
  fov: number // demi-angle vertical, radians
  ortho: boolean
  near: number
  far: number
}

export interface DsAmbience {
  when?: number // montrée seulement si la météo affichée est celle-ci (brouillard : Anti-Brume l'enlève)
  fog?: { png: string; top: number; height: number } // dégradé 1 px de large ; top = px au nord du joueur
  veil?: {
    png: string // 256 px de large
    w: number
    h: number
    alpha: number // 0 à 1
    behind?: boolean // derrière le décor : visible dans les vides seulement
    drift?: boolean // taches de lumière de la forêt : suivent le décor
  }
}

/** Profondeur (le long du regard) du sol situé `north` unités au nord du joueur. */
export const viewDepth = (cam: DsFieldCamera, north: number): number => cam.distance + north * Math.cos(cam.pitch)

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

/** Bande de sol que montre l'écran DS : px au nord (haut) et au sud (bas, négatif) du joueur. */
export function screenExtent(cam: DsFieldCamera): { top: number; bottom: number } {
  if (cam.ortho) {
    const half = (cam.distance * Math.tan(cam.fov)) / Math.sin(cam.pitch)
    return { top: half, bottom: -half }
  }
  const at = (s: number): number => (cam.distance / (1 - (s * Math.tan(cam.fov)) / Math.tan(cam.pitch)) - cam.distance) / Math.cos(cam.pitch)
  return { top: at(1), bottom: at(-1) }
}
