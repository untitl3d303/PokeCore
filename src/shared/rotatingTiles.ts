// Flèches tournantes de l'arène d'Algatia et de la Maison Piège 7 (décomp : rotating_tile_puzzle) : des cases fléchées de 5 couleurs
// (une couleur par bouton) ; appuyer sur un bouton fait avancer d'une case, dans le sens de la flèche, chaque personnage posé
// sur une flèche de cette couleur, puis le fait pivoter du même angle que la flèche. Logique pure (testée), sans écran.
export type Dir = 'up' | 'down' | 'left' | 'right'

export const TRICK_ARROW_START = 0x298 // premier bloc de flèche (jaune, vers la droite) ; les blocs de la ROM sont communs aux deux langues
export const GYM_ARROW_START = 0x250 // arène d'Algatia : mêmes flèches, rangées ailleurs dans ses blocs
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

// Premier bloc de flèche d'une carte, d'après ses scripts : initrotatingtilepuzzle 1 = Maison Piège, 0 = arène d'Algatia ; null sans énigme.
export function arrowStart(scripts: Record<string, (string | number)[][]>): number | null {
  for (const code of Object.values(scripts)) for (const ins of code) if (ins[0] === 'initrotatingtilepuzzle') return ins[1] === 1 ? TRICK_ARROW_START : GYM_ARROW_START
  return null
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

// Places des personnages déplacés, rangées dans la partie : comme le jeu, un téléporteur de la même carte ou une partie
// rechargée les garde ; sortir de la carte les remet au départ.
export interface RotSpots { group: number; map: number; at: Record<number, { x: number; y: number; dir: Dir }> }
const FACE_TYPE: Record<Dir, number> = { up: 7, down: 8, left: 9, right: 10 } // mouvements « immobile, tourné vers »

export function addRotSpots(old: RotSpots | undefined, group: number, map: number, moved: { id: number; x: number; y: number; dir: Dir }[]): RotSpots {
  const at = old && old.group === group && old.map === map ? { ...old.at } : {}
  for (const m of moved) at[m.id] = { x: m.x, y: m.y, dir: m.dir }
  return { group, map, at }
}

// À l'arrivée sur une carte : ce qu'il faut remettre en place. Une place hors des flèches (partie abîmée) annule tout.
export function rotSpotOps(spots: RotSpots | undefined, group: number, map: number, arrows: RotArrows | undefined): ({ k: 'pos'; id: number; x: number; y: number } | { k: 'movement'; id: number; type: number })[] {
  if (!spots || !arrows || spots.group !== group || spots.map !== map) return []
  const all = Object.entries(spots.at)
  if (all.some(([, p]) => arrows.cells[p.y * arrows.w + p.x] === undefined)) return []
  return all.flatMap(([id, p]) => [{ k: 'pos' as const, id: Number(id), x: p.x, y: p.y }, { k: 'movement' as const, id: Number(id), type: FACE_TYPE[p.dir] }])
}

export function cleanRotSpots(v: RotSpots | undefined): RotSpots | undefined {
  if (!v || typeof v !== 'object' || !Number.isInteger(v.group) || !Number.isInteger(v.map) || !v.at || typeof v.at !== 'object') return undefined
  const all = Object.entries(v.at)
  const ok = all.length > 0 && all.length <= 64 && all.every(([id, p]) => Number.isInteger(Number(id)) && !!p && Number.isInteger(p.x) && Number.isInteger(p.y) && ARROW_DIRS.includes(p.dir))
  return ok ? v : undefined
}
