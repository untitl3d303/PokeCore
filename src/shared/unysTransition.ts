// Temps et caméra des transitions 3D de Blanc 2 : deux éclairs blancs, le modèle (30 images par seconde), fondu au blanc
// sur ses 20 dernières images. La caméra regarde le modèle de haut : à l'image 0 il couvre l'écran.
import type { CutinData } from './unysCutin'
import type { DemoData, DemoUnit } from './unysDemo'

/** Ce que la fenêtre reçoit : un modèle 3D, une découpe de la capture (numéro d'effet) ou une séquence 3D. */
export type UnysEncounterArt = { model: DemoUnit } | { wipe: number } | { cutin: CutinData }

const FPS = 30
const FLASH = 8 // images pour un aller ou un retour
export const UNYS_FLASHES = 4 * FLASH
const FADE = 20
const HEIGHT = 1000
const HALF = 192 // demi-hauteur du plan du modèle
/** Caméra au format des courbes des cinématiques : immobile, penchée à la verticale. */
function camera(frames: number): Uint8Array {
  const out = new Uint8Array(8 + frames * 24)
  const v = new DataView(out.buffer)
  v.setUint32(0, frames, true)
  out[5] = out[6] = 1 // rotation puis place
  for (let f = 0; f < frames; f++) [-90, 0, 0, 0, HEIGHT, 0].forEach((n, i) => v.setFloat32(8 + f * 24 + i * 4, n, true))
  return out
}

export function unysTransitionDemo(unit: DemoUnit, screen: Uint8Array, frames: number): DemoData {
  return {
    camera: camera(frames), units: [unit], cmds: [], endCmds: [], fps: FPS,
    fovy: (2 * Math.atan(HALF / HEIGHT) * 180) / Math.PI, near: 16, far: 4096, clear: 0,
    fadeIn: { white: false, frames: 0 }, fadeOut: { white: true, frames: 0 }, light: null, screen
  }
}

/** Blancheur (0 à 1) à l'image t : les éclairs, puis la fin du modèle (`frames` images). */
export function unysTransitionWhite(t: number, frames: number): number {
  if (t < UNYS_FLASHES) {
    const p = t % (2 * FLASH)
    return (p < FLASH ? p : 2 * FLASH - p) / FLASH
  }
  const f = t - UNYS_FLASHES
  return Math.max(0, Math.min(1, (f - (frames - FADE)) / FADE))
}
