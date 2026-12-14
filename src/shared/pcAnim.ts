// PC qui s'allume : le jeu échange le bloc de l'ordinateur (écran éteint -> écran allumé) par MapGridSetMetatileIdAt.
// Blocs lus dans la ROM par l'émulateur (src/main/gbaPcEffect.ts, cache pcEffect.json) : paires éteint -> allumé,
// ex. Rouge Feu 0x62 -> 0x63 (Centres et maisons), 0x28F -> 0x28A (chambre) ; Émeraude 0x4 -> 0x5, chambres 0x25A / 0x259.
// Clignotement (tâche de la ROM) : 5 changements espacés de 6 images (60 par seconde) : allumé, éteint, allumé, éteint, allumé.
import { EM_SPECIAL_ONLY } from './specialMap'

// Specials des scripts (numéros Rouge Feu ; Émeraude = numéros propres) : allumer / éteindre l'écran (VAR_0x8004 = lieu),
// PC du joueur (stockage d'objets) : 249 BedroomPC (chambre), 250 PlayerPC (PC des Centres en Émeraude).
export const PC_ON_SPECIALS = [214, EM_SPECIAL_ONLY + 217]
export const PC_OFF_SPECIALS = [215, EM_SPECIAL_ONLY + 218]
export const PLAYER_PC_SPECIALS = [249, 250]

export const PC_FLASH_TICKS = 6
export const PC_FLASH_STATES: boolean[] = [true, false, true, false, true]

export type PcPairs = Record<number, number>

export interface PcEffect {
  /** par lieu (VAR_0x8004) : bloc éteint et allumé */
  places: { off: number; on: number }[]
}

// Paires éteint -> allumé (pour les cases PC des cartes : comportement « PC » de la ROM).
export function pcPairs(e: PcEffect | null | undefined): PcPairs {
  const out: PcPairs = {}
  for (const p of e?.places ?? []) out[p.off] = p.on
  return out
}

// Numéros de blocs à dessiner à part pour un PC dont la case porte le bloc `id` (éteint + allumé), ou [] si inconnu.
export function pcBlocks(pairs: PcPairs, id: number): number[] {
  const on = pairs[id]
  return on === undefined ? [] : [id, on]
}

// Bloc à afficher au `step`-ième clignotement (0 à 4) pour un PC éteint de bloc `id`.
export function pcFlashBlock(pairs: PcPairs, id: number, step: number): number {
  const on = pairs[id]
  if (on === undefined) return id
  return PC_FLASH_STATES[Math.min(step, PC_FLASH_STATES.length - 1)] ? on : id
}

// Case du PC allumé par un script (specials 214 / EM217) : devant le joueur s'il regarde en haut, en diagonale haute
// s'il regarde à gauche / à droite (comme la ROM : dx -1 / +1, dy -1).
export function pcScriptTile(x: number, y: number, facing: 'up' | 'down' | 'left' | 'right'): { x: number; y: number } {
  if (facing === 'left') return { x: x - 1, y: y - 1 }
  if (facing === 'right') return { x: x + 1, y: y - 1 }
  if (facing === 'up') return { x, y: y - 1 }
  return { x, y }
}
