// Fenêtre « Reel Time » de la machine à sous (bonus Pikachu) : images et données lues dans la ROM (gbaSlotReelTime).
import type { DispAnimCmd } from './slotDisplayTypes'

export const RT_SPRITES = ['pikachu', 'antennae', 'machine', 'broken', 'numbers', 'shadow', 'gap', 'bolt', 'aura', 'explosion', 'duck', 'smoke'] as const
export type RtName = (typeof RT_SPRITES)[number]

// Un sprite : `frames` images de w x h côte à côte dans `file` (slot-rt-<nom>.png, couleur 0 transparente).
// (ox, oy) = coin haut gauche de l'image par rapport à la position du sprite (centre pour un sprite simple).
export interface RtSprite {
  file: string
  frames: number
  w: number
  h: number
  ox: number
  oy: number
  pal: number[] // 16 couleurs GBA
  anims: DispAnimCmd[][] // images = n° de cadre dans le fichier
  // CreateSprite(x, y, ordre) vus dans le code, dans l'ordre ; x ou y null = calculé par la console
  // (x = place - décalage de l'écran). Ordre : plus petit = devant.
  at: { x: number | null; y: number | null; z: number }[]
}

export interface SlotReelTimeMeta {
  sprites: Record<RtName, RtSprite>
  auraFlash: { file: string; index: number } // palette de l'aura avec sa couleur n° `index` passée au blanc (éclat)
  // fenêtre : grille cols x rows posée sur le fond 1 (même tuiles et palettes que le meuble), 1re ligne `row0`
  window: { file: string; cols: number; rows: number; row0: number; map: string } // map = base64, cases 16 bits
  motion: { pikachuAnim: number[]; boltDelay: number[]; auraFlashDelay: number[] } // par palier de vitesse du rouleau
}
