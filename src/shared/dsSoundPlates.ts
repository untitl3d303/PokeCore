// Plaques sonores de HeartGold : zones d'une carte où un bruit tourne en boucle (cascade, vent, mer...) et où la
// musique baisse. Lues dans le terrain de la ROM (main/nds/gen4/dsSoundPlates), jouées par renderer/game/dsSoundPlates.
import { sinnohFlag } from './sinnohFlags'

export interface SoundPlate {
  x: number // cases de la carte, bornes comprises
  y: number
  x2: number
  y2: number
  seq: number // séquence de l'archive son de la ROM
  volume: number // volume du bruit (0 à 127, échelle de la console)
  music: number // volume laissé à la musique
  off?: number // drapeau du moteur qui fait taire cette plaque
}

// drapeaux de l'histoire qui font taire un bruit (supposé : numéros de la décompilation)
export const PLATE_OFF = {
  waterfall: sinnohFlag(0x981), // cascade de l'arène d'Irisia
  barrier: sinnohFlag(0x9a6), // barrière électrique de l'arène de Carmin
  snoring: sinnohFlag(0xf9), // Ronflex réveillé
  motor: sinnohFlag(0xca) // repaire Rocket vidé
} as const

/** La plaque de la case : la dernière de la liste l'emporte (elles se superposent). */
export function plateAt(plates: readonly SoundPlate[], x: number, y: number, flags: readonly number[] = []): SoundPlate | null {
  let hit: SoundPlate | null = null
  for (const p of plates) if (x >= p.x && x <= p.x2 && y >= p.y && y <= p.y2) hit = p
  return hit?.off !== undefined && flags.includes(hit.off) ? null : hit
}

/** Gain d'un volume de la console (la courbe est le carré, comme pour les fondus des scripts). */
export const dsLevel = (volume: number): number => Math.min(1, Math.max(0, volume / 127) ** 2)
