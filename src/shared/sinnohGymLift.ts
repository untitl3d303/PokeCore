// Plateformes de Joliberges, chiffres du code de la ROM (30 images par seconde) : 8 points par image dans les deux sens,
// un étage tous les 160 points, étages dévoilés au passage, vue qui suit la hauteur du joueur avec six images de retard.
export const FLOOR_H = 160
export const PLATE_SPEED = 8
export const VIEW_DELAY = 6
const START = 1 // image du bruit de départ, avant de bouger
const END = 2 // images entre l'arrêt et la main rendue

const FPS = 30
const FALLBACK = { distance: 666.92, pitch: 1.0306 }

export interface GymCamera { distance: number; pitch: number } // caméra de la salle, lue dans la ROM

/** Images de trajet pour cette distance en points. */
export const plateFrames = (length: number): number => Math.ceil(Math.abs(length) / PLATE_SPEED)

/** Durée d'un trajet, joueur retenu, en millisecondes : à plat il avance tout du long, en montant il attend l'arrêt. */
export const rideMs = (length: number, climbs: boolean): number => ((plateFrames(length) + (climbs ? START + END : 0)) * 1000) / FPS

/** Part du trajet faite au bout de `t` images (0 à 1). */
export const rideAt = (length: number, t: number): number => Math.min(1, Math.max(0, ((t - START) * PLATE_SPEED) / Math.max(1, Math.abs(length))))

/** Images jusqu'à ce que la vue ait rattrapé le joueur. */
export const viewFrames = (length: number): number => START + plateFrames(length) + VIEW_DELAY

/** L'étage `floor` (0 à 3) est montré quand le joueur est à cette hauteur. */
export const floorShown = (floor: number, height: number): boolean => floor === 0 || height >= (floor - 1) * FLOOR_H + 16

/** Un étage encore au-dessus du joueur passe devant lui, jusqu'à ce que sa tête sorte par le trou. */
export const floorAhead = (floor: number, height: number): boolean => floor * FLOOR_H - height > 24

/** Taille d'un plan à la hauteur `at` pour une vue posée à la hauteur `view` : plus bas = plus loin = plus petit. */
export function planeScale(at: number, view: number, cam: GymCamera = FALLBACK): number {
  return at === view ? 1 : cam.distance / (cam.distance + (view - at) * Math.sin(cam.pitch))
}

/** Un point du décor (pixels de la carte, à plat) vu depuis la hauteur `view`, la vue centrée sur `eye`. */
export function onPlane([x, y]: readonly [number, number], at: number, view: number, eye: readonly [number, number], scale: number, lift: number): [number, number] {
  if (at === view) return [x, y]
  return [eye[0] + scale * (x - eye[0]), eye[1] + scale * (y - eye[1] + lift * (view - at))]
}
