// Puzzles de dalles des Ruines d'Alpha : règles pures. Grille 6 x 6 sans ses coins ; les 16 dalles sont résolues
// quand elles remplissent le carré du milieu, à leur rang et à l'endroit. Une dalle n'est jamais retirée ni perdue.
export const PUZZLE_SIDE = 6

/** Dalle : case, quarts de tour (0 à 3, sens des aiguilles), fixe ou non. Son rang dans la liste = son dessin. */
export interface PuzzleTile { x: number; y: number; rot: number; fixed: boolean }

/** Ce que la fenêtre reçoit : images (PNG en base64), textes et numéros des bruits, tous lus dans la ROM. */
export interface PuzzleArt {
  board: string // 256 x 192
  tiles: string[] // 16 dalles de 32 x 32
  marks: string[] // 32 x 32 : case visée, case visée qui est celle de départ, case de départ
  ghost: string // 32 x 32 : repère sous la dalle tenue
  quit: string // bouton « quitter », posé en (208, 168)
  quitText: string
  hint: string
  confirm: string
  start: PuzzleTile[]
  sounds: { pick: number; turn: number; back: number; done: number; select: number }
}

const corner = (v: number): boolean => v === 0 || v === PUZZLE_SIDE - 1
export const inGrid = (x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < PUZZLE_SIDE && y < PUZZLE_SIDE && !(corner(x) && corner(y))

export const tileAt = (p: readonly PuzzleTile[], x: number, y: number): number => p.findIndex((t) => t.x === x && t.y === y)

/** La dalle `i` peut-elle être posée là ? (sa propre case compte comme libre) */
export function canPlace(p: readonly PuzzleTile[], i: number, x: number, y: number): boolean {
  const there = tileAt(p, x, y)
  return !!p[i] && !p[i].fixed && inGrid(x, y) && (there < 0 || there === i)
}

/** Pose la dalle ; refusée = rien ne change. */
export const move = (p: PuzzleTile[], i: number, x: number, y: number): PuzzleTile[] =>
  canPlace(p, i, x, y) ? p.map((t, k) => (k === i ? { ...t, x, y } : t)) : p

export const rotate = (p: PuzzleTile[], i: number): PuzzleTile[] =>
  p[i] && !p[i].fixed ? p.map((t, k) => (k === i ? { ...t, rot: (t.rot + 1) % 4 } : t)) : p

export const homeOf = (i: number): { x: number; y: number } => ({ x: (i % 4) + 1, y: Math.floor(i / 4) + 1 })

export const solved = (p: readonly PuzzleTile[]): boolean =>
  p.length === 16 && p.every((t, i) => !t.rot && t.x === homeOf(i).x && t.y === homeOf(i).y)

/** Table de départ du jeu : 36 octets (rang 1 à 16, rotation, fixe), case par case ; null si la forme ne va pas. */
export function readPuzzle(b: Uint8Array): PuzzleTile[] | null {
  const tiles: (PuzzleTile | undefined)[] = Array(16)
  for (let at = 0; at < PUZZLE_SIDE * PUZZLE_SIDE; at++) {
    const v = b[at]
    if (!v) continue
    const rank = (v & 31) - 1
    if (rank < 0 || rank > 15) return null
    // une dalle citée deux fois garde la dernière place, comme dans le jeu
    tiles[rank] = { x: at % PUZZLE_SIDE, y: Math.floor(at / PUZZLE_SIDE), rot: (v >> 5) & 3, fixed: v >= 128 }
  }
  const all = Array.from(tiles).filter((t): t is PuzzleTile => !!t)
  if (all.length !== 16) return null
  const sound = all.every((t, i) => inGrid(t.x, t.y) && (!t.fixed || (!t.rot && t.x === homeOf(i).x && t.y === homeOf(i).y)))
  return sound && new Set(all.map((t) => t.y * PUZZLE_SIDE + t.x)).size === 16 ? all : null
}
