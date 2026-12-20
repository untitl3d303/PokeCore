// Décorations des bases secrètes qui réagissent au pas ou à la touche A (Émeraude) : paillettes, porte déchirable,
// ornement de sable, écrans de télévision et trophées. Règles pures, testées ; les cases se reconnaissent à leur comportement
// et les blocs par leur numéro (identiques dans les deux ROM, vérifiés par romSecretBaseFx.test).
// Ce que la ROM ne fait PAS : les tapis « surf, foudre, déflagration, poudreuse, attraction, abîme, picots » sont de simples
// tapis posés (aucun comportement propre) ; aucune case « trou » n'existe dans les cartes de base (la planche solide est un sol).
const E = (n: number): number => 0x100 | n
export const MB_BREAKABLE_DOOR = E(190)
export const MB_SAND_ORNAMENT = E(191)
export const MB_TV_SHIELD = E(196)

// Paillettes : 32 images d'existence, la clochette retentit à la 8e (son 195 de la table des chansons).
export const GLITTER_FRAMES = 32
export const GLITTER_BELL_AT = 8
export const GLITTER_SE = 195

// Porte déchirable (bloc du bas = comportement 190) : au pas, elle s'ouvre tout de suite si on la franchit vers le sud (regard bas),
// 8 images plus tard vers le nord, jamais de côté. Blocs « ouverts » : bas et haut.
export const DOOR_OPEN_BOTTOM = 0x276
export const DOOR_OPEN_TOP = 0x26e
export const DOOR_SE = 77
export const DOOR_NORTH_DELAY = 8
export type FacingDir = 'up' | 'down' | 'left' | 'right'
export function doorBreak(facing: FacingDir): { delay: number } | null {
  return facing === 'down' ? { delay: 0 } : facing === 'up' ? { delay: DOOR_NORTH_DELAY } : null
}

// Ornement de sable (pied = comportement 191) : A devant lui l'écroule. Le haut devient le mur nu (s'il était contre le mur du fond)
// ou le haut brisé ; le pied devient du sol, puis 18 images plus tard un tas impassable.
export const SAND_TOP_WALL = 0x286
export const SAND_WALL_MID = 0x202
export const SAND_BROKEN_TOP = 0x284
export const SAND_GROUND = 0x20a
export const SAND_BROKEN_BASE = 0x28c
export const SAND_BASE_DELAY = 18
export const SAND_SE = 131
export const SAND_BLOCKS = [SAND_WALL_MID, SAND_BROKEN_TOP, SAND_GROUND, SAND_BROKEN_BASE]
export interface BlockEdit { dy: number; id: number; wall: boolean; at: number }
export function sandCollapse(blockAbove: number | undefined): BlockEdit[] {
  const wall = (blockAbove ?? -1) === SAND_TOP_WALL
  return [
    { dy: -1, id: wall ? SAND_WALL_MID : SAND_BROKEN_TOP, wall, at: 0 },
    { dy: 0, id: SAND_GROUND, wall: false, at: 0 },
    { dy: 0, id: SAND_BROKEN_BASE, wall: true, at: SAND_BASE_DELAY }
  ]
}

// Blocs à dessiner à part sur les cartes de base pour ces effets.
export const FX_BLOCKS = [DOOR_OPEN_BOTTOM, DOOR_OPEN_TOP, ...SAND_BLOCKS]

// Télévisions et trophées (comportement 196) : A devant eux. Blocs du pied (les mêmes dans les deux ROM).
export type ShowKind = 'gold' | 'silver' | 'tv' | 'roundTv' | 'cuteTv'
const SHOW_BLOCKS: [number, ShowKind][] = [[0x336, 'gold'], [0x337, 'gold'], [0x2de, 'silver'], [0x2df, 'silver'], [0x2f4, 'tv'], [0x2f5, 'roundTv'], [0x2f6, 'cuteTv']]
export const SHOW_KINDS: ShowKind[] = ['gold', 'silver', 'tv', 'roundTv', 'cuteTv'] // ordre de l'appel au processus principal
export const showKind = (block: number | undefined): ShowKind | null => SHOW_BLOCKS.find(([b]) => b === ((block ?? -1) & 0x3ff))?.[1] ?? null

// Tapis de saut : tant que le joueur reste sur la case (sans bouger ni être retenu), il saute de nouveau.
export const JUMP_REPEAT_MAX = 600 // garde-fou : 5 minutes de sauts d'affilée
export const shouldJumpAgain = (n: number, onTile: boolean, moving: boolean, locked: boolean): boolean => n < JUMP_REPEAT_MAX && onTile && !moving && !locked
