// Planches des personnages vues d'une caméra tournée : l'image « de face » devient « de dos » quand on le regarde de
// derrière. Rangement des planches : celui de shared/npcMove et shared/gait (face, dos, côté ; la droite est le côté en
// miroir). Rangs des sens : 0 haut, 1 droite, 2 bas, 3 gauche. Calcul pur, sans objet neuf.

const DIR = [2, 0, 3] // image debout -> sens (face, dos, côté)
const STAND = [1, 2, 0, 2] // sens -> face, dos ou côté

/** Sens de la carte vers lequel une image et son miroir sont tournés. */
export function frameDir(frames: number, frame: number, flip: boolean): number {
  let k: number
  if (frames === 7) k = frame < 3 ? frame : frame < 5 ? frame - 3 : 2
  else if (frame < 3) k = frame
  else if (frame < 9) k = (frame - 3) >> 1
  else k = Math.floor((frame - 9) / 3)
  const d = DIR[k] ?? 2
  return d === 3 && flip ? 1 : d
}

/** La même pose (debout, pas, course) tournée vers `dir`. Le miroir est à mettre quand `dir` vaut 1. */
export function turnedFrame(frames: number, frame: number, dir: number): number {
  const k = STAND[dir]
  if (frames === 7) return frame < 3 ? k : k === 2 ? (frame === 6 ? 6 : 5) : 3 + k
  if (frame < 3) return k
  if (frame < 9) return 3 + k * 2 + ((frame - 3) & 1)
  return 9 + k * 3 + ((frame - 9) % 3)
}

/** Quart de tour du regard de la caméra (0 vers le nord, 1 vers l'est) ; garde `was` près des diagonales. */
export function cameraQuarter(fx: number, fz: number, was: number): number {
  const turn = Math.atan2(fx, -fz) / (Math.PI / 2)
  const off = ((((turn - was) % 4) + 6) % 4) - 2
  return Math.abs(off) < 0.6 ? was : (Math.round(turn) + 4) % 4
}
