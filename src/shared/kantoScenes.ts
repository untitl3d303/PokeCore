// Ascenseurs et départ du Paquebot (Rouge Feu / Vert Feuille) : données lues dans la ROM (main/gbaKantoScenes) et calculs.

export const GET_ELEVATOR_FLOOR = 216 // VAR de l'étage actuel, d'après la carte d'où l'on vient (destination dynamique)
export const ELEVATOR_CURSOR = 440 // cran de départ du menu des étages
export const ANIMATE_ELEVATOR = 273 // secousse, sons et fenêtre qui défile
export const FLOOR_WINDOW = 306 // fenêtre « étage actuel » (VAR_0x8005)
export const CLOSE_FLOOR_WINDOW = 352
export const SS_ANNE_LEAVES = 401
export const ELEVATOR_SPECIALS = [GET_ELEVATOR_FLOOR, ELEVATOR_CURSOR, ANIMATE_ELEVATOR, FLOOR_WINDOW, CLOSE_FLOOR_WINDOW]

export interface ElevatorData {
  floorVar: number
  floor: number // étage quand la carte d'origine n'est pas dans la liste
  floors: Record<string, number> // « groupe.carte » -> étage
  cursors: Record<string, number> // « groupe.carte » -> entrée du menu où l'ouvrir (0 si absent)
  title: string
  names: string[] // nom de chaque valeur d'étage
  window: { x: number; y: number; w: number; h: number } // en cases de 8 px sur l'écran de 240 x 160 (sans le cadre)
  shakes: number[] // nombre de secousses selon le nombre d'étages (0 à 8)
  steps: number[] // nombre d'images de la fenêtre de l'ascenseur selon le nombre d'étages
  up: number[][] // 3 lignes de 3 blocs : l'image n de la ligne i
  down: number[][]
  se: number
  seEnd: number
}

export const FRAMES_PER_SHAKE = 3
export const FRAMES_PER_STEP = 6
const VIEW_X = 1 // coin de la fenêtre 3 x 3 sur la carte de l'ascenseur

export interface ElevatorTrip {
  ms: number // durée de la secousse
  views: { ms: number; tiles: { x: number; y: number; id: number }[] }[]
}
// from = étage actuel (VAR_0x8005), to = étage choisi (VAR_0x8006) ; on monte quand la valeur augmente.
export function elevatorTrip(d: ElevatorData, from: number, to: number): ElevatorTrip {
  const n = Math.min(8, Math.abs(from - to))
  const table = from > to ? d.down : d.up
  const views = Array.from({ length: d.steps[n] ?? 0 }, (_, k) => ({
    ms: (k * FRAMES_PER_STEP * 1000) / 60,
    tiles: table.flatMap((row, i) => [0, 1, 2].map((j) => ({ x: j + VIEW_X, y: i, id: row[(k + 1) % 3] })))
  }))
  return { ms: ((d.shakes[n] ?? 0) * FRAMES_PER_SHAKE * 1000) / 60, views }
}

export interface AnneData {
  wake: string // base64 : 2 images de 16 x 32 côte à côte
  smoke: string // base64 : 4 images de 16 x 16
  horn: number
}
// Départ : attente avant que le bateau bouge (images), vitesse (images par pixel), fumée toutes les N images.
export const ANNE = { delay: 50, perPixel: 5, smokeEvery: 70, endWait: 40, gone: -120, wakeBack: 80, smokeBack: 49, wakeY: 109, smokeY: 78 }
export const SMOKE_FRAMES = [10, 20, 20, 30] // durée de chaque image de la fumée
export const WAKE_FRAME = 12
// Numéro d'image de la fumée à l'âge donné (images du jeu) ; null = bouffée finie.
export function smokeFrame(age: number): number | null {
  let t = age
  for (let i = 0; i < SMOKE_FRAMES.length; i++) {
    if (t < SMOKE_FRAMES[i]) return i
    t -= SMOKE_FRAMES[i]
  }
  return null
}
// Images de traversée avant que le bateau ait disparu : `start` = abscisse d'écran du centre du bateau (240 de large).
export const anneTravel = (start: number): number => Math.max(0, (Math.floor(start - ANNE.gone) + 1) * ANNE.perPixel)
