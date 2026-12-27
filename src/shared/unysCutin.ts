// Séquences 3D courtes d'Unys (commandes 411 et 557) : deux modèles et des particules par-dessus le terrain.
import type { DemoUnit } from './unysDemo'

export interface CutinData {
  units: DemoUnit[]
  particles: Uint8Array | null // fichier de particules
  particleDelay: [number, number] // images avant chaque émetteur
  dim: boolean // le terrain est assombri derrière
  flat?: boolean // entrée en combat : vue sans perspective de 128x96, finit au blanc
  swaps?: Record<string, Uint8Array> // textures du modèle remplacées, par nom (portraits, noms)
}

/** Caméra immobile (déplacement seul), au format des courbes des cinématiques. */
export function stillCamera(frames: number, z: number): Uint8Array {
  const out = new Uint8Array(8 + frames * 12)
  const v = new DataView(out.buffer)
  v.setUint32(0, frames, true)
  out[6] = 1
  for (let f = 0; f < frames; f++) v.setFloat32(8 + f * 12 + 8, z, true)
  return out
}
