// Flèches tournantes de la Maison Piège 7 (décomp : rotating_tile_puzzle, côté Maison Piège) : des cases fléchées de 5 couleurs
// (une couleur par bouton) ; appuyer sur un bouton fait avancer d'une case, dans le sens de la flèche, chaque personnage posé
// sur une flèche de cette couleur, puis le fait pivoter du même angle que la flèche. Logique pure (testée), sans écran.
export type Dir = 'up' | 'down' | 'left' | 'right'

export const TRICK_ARROW_START = 0x298 // premier bloc de flèche (jaune, vers la droite) ; les blocs de la ROM sont communs aux deux langues
export const ARROW_ROW = 8 // 8 blocs par couleur : droite, bas, gauche, haut, puis 4 variantes sans mouvement
export const ARROW_COLORS = 5
export const ARROW_DIRS: Dir[] = ['right', 'down', 'left', 'up']
const STEP: Record<Dir, [number, number]> = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] }

// case (y * largeur + x) -> code de flèche (couleur * 8 + colonne) ; seules les cases fléchées figurent
export interface RotArrows { w: number; cells: Record<number, number> }

export function arrowCells(blocks: number[], w: number, start = TRICK_ARROW_START): RotArrows {
  const cells: Record<number, number> = {}
  blocks.forEach((b, i) => {
    const code = b - start
    if (code >= 0 && code < ARROW_COLORS * ARROW_ROW) cells[i] = code
  })
  return { w, cells }
}

export interface RotObject { id: number; x: number; y: number }
export interface RotMove { id: number; dir: Dir; from: number; to: { x: number; y: number } } // from = colonne de la flèche quittée

// Objets posés sur une flèche mobile (colonnes 0 à 3) de la couleur `color` : leur déplacement d'une case.
export function rotatingMoves(arrows: RotArrows, objs: RotObject[], color: number): RotMove[] {
  const out: RotMove[] = []
  for (const o of objs) {
    const code = arrows.cells[o.y * arrows.w + o.x]
    if (code === undefined || Math.floor(code / ARROW_ROW) !== color || code % ARROW_ROW >= 4) continue
    const col = code % ARROW_ROW
    const [dx, dy] = STEP[ARROW_DIRS[col]]
    out.push({ id: o.id, dir: ARROW_DIRS[col], from: col, to: { x: o.x + dx, y: o.y + dy } })
  }
  return out
}

// Après le déplacement : le personnage tourne selon (colonne de la flèche d'arrivée - colonne de départ), comme le jeu :
// différence négative ou 3 = quart de tour anti-horaire (horaire pour -3), positive = horaire, nulle = rien. Ordre : droite, bas, gauche, haut.
export function rotatedFacing(facing: Dir, fromCol: number, toCell: number | undefined): Dir {
  if (toCell === undefined) return facing
  const diff = (toCell % ARROW_ROW) - fromCol
  const rot = diff < 0 || diff === 3 ? (diff === -3 ? 1 : -1) : diff > 0 ? 1 : 0
  return ARROW_DIRS[(ARROW_DIRS.indexOf(facing) + rot + 4) % 4]
}
