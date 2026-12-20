// Tapis et pièges des bases secrètes (Émeraude) : ce qui réagit quand on marche dessus. Règles pures, testées ; les cases se
// reconnaissent à leur comportement de case (numéros de la ROM + 0x100, comme le reste de shared/secretBase), les tapis de
// notes et les ballons par l'ordre des décorations de la ROM (numéros croissants).
import type { DecorDef } from './decorations'
import { MB_BREAKABLE_DOOR } from './secretBaseFx'

const E = (n: number): number => 0x100 | n
export const MB_BALLOON = E(184)
export const MB_GLITTER_MAT = E(186)
export const MB_JUMP_MAT = E(187)
export const MB_SPIN_MAT = E(188)
export const MB_SOUND_MAT = E(189)

export type MatKind = 'balloon' | 'glitter' | 'jump' | 'spin' | 'sound' | 'door'
export function matKind(behavior: number): MatKind | null {
  switch (behavior) {
    case MB_BALLOON: return 'balloon'
    case MB_GLITTER_MAT: return 'glitter'
    case MB_JUMP_MAT: return 'jump'
    case MB_SPIN_MAT: return 'spin'
    case MB_SOUND_MAT: return 'sound'
    case MB_BREAKABLE_DOOR: return 'door'
    default: return null
  }
}

// Bruitages (numéros de chansons de la ROM d'Émeraude) : 8 notes du Do grave au Do aigu ; ballons rouge, bleu, jaune puis boule de boue.
export const NOTE_SE = [62, 63, 64, 65, 66, 67, 68, 69]
export const BALLOON_SE = [74, 75, 76, 78]

// Décorations dont le bloc a ce comportement, par numéro croissant (ordre du jeu : notes Do..Do aigu, ballons rouge..boule).
export function decorsWithBehavior(defs: DecorDef[], behaviorOfTile: (tile: number) => number | undefined, behavior: number): DecorDef[] {
  return defs.filter((d) => d.tiles.length > 0 && behaviorOfTile(d.tiles[0]) === behavior).sort((a, b) => a.id - b.id)
}

// Son d'un tapis de notes / d'un ballon d'après le numéro de bloc ; undefined = inconnu (aucun son).
export function seOfTile(defs: DecorDef[], behaviorOfTile: (tile: number) => number | undefined, kind: 'sound' | 'balloon', tile: number): number | undefined {
  const list = decorsWithBehavior(defs, behaviorOfTile, kind === 'sound' ? MB_SOUND_MAT : MB_BALLOON)
  const i = list.findIndex((d) => d.tiles[0] === tile)
  return i < 0 ? undefined : (kind === 'sound' ? NOTE_SE : BALLOON_SE)[i]
}

// Ballon : images « éclaté » = bloc + 1, + 2, + 3, posées 7, 14 et 21 images après le pas (le bruit part à la 2e).
export const BALLOON_STEPS = [
  { at: 7, add: 1, sound: false },
  { at: 14, add: 2, sound: true },
  { at: 21, add: 3, sound: false }
]
export const BALLOON_POP_TILES = 3 // blocs à ajouter derrière chaque ballon dans les images de la carte
export const MAT_NOTE_DELAY = 7 // le bruit d'un tapis de notes part 7 images après le pas

// Tapis de saut : le joueur saute sur place (regard gardé), 32 images ; tapis de rotation : il tourne sur lui-même (4 regards, 4 images chacun, 2 tours).
export const JUMP_FRAMES = 32
export const JUMP_HEIGHT = 8
export const SPIN_FRAMES = 32
export const jumpOffset = (f: number): number => 0 - Math.round(Math.sin((Math.min(Math.max(f, 0), JUMP_FRAMES) / JUMP_FRAMES) * Math.PI) * JUMP_HEIGHT) || 0
const SPIN_ORDER = ['down', 'left', 'up', 'right'] as const
export const spinDirection = (f: number): (typeof SPIN_ORDER)[number] => SPIN_ORDER[Math.floor(f / 4) % 4]
