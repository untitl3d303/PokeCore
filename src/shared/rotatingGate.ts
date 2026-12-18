// Portes tournantes (Émeraude : arène de Cimetronelle, Maison des Pièges). Règles pures ; toutes les tables viennent de la
// ROM (main/gbaRotGate). Une porte = un pivot (coin haut-gauche de la case x, y) et des bras de 1 ou 2 cases qui tournent d'un
// quart de tour quand le joueur marche dans un bras, si la place est libre. Orientation 0 à 3 (quarts de tour horaires).

export interface RotGatePuzzle {
  group: number
  map: number
  gates: { x: number; y: number; shape: number; orient: number }[]
}

export interface RotGateData {
  puzzles: RotGatePuzzle[]
  rot: number[][] // 4 tables de 16 cases (4 x 4 autour du pivot) : haut, bas, gauche, droite ; 255 = rien, sinon sens << 4 | bras
  cw: number[] // positions (x, y) des bras pendant un quart de tour horaire (8 couples)
  acw: number[] // idem anti-horaire
  layout: number[] // 12 formes x 8 : (bras court, bras long) pour nord, est, sud, ouest
  shapes: { y: number; size: number }[] // position et taille de chaque forme dans l'image
  png: string
  palNum: number
  se: number // bruitage de la rotation (chanson de la table)
  slowFrames: number // images d'un quart de tour (marche)
  fastFrames: number // idem en courant / à vélo
}

export type GateDir = 'up' | 'down' | 'left' | 'right'
const DIR_INDEX: Record<GateDir, number> = { up: 0, down: 1, left: 2, right: 3 }

export interface GateTurn {
  gate: number
  clockwise: boolean
}

export function puzzleOf(data: RotGateData | null | undefined, group: number, map: number): RotGatePuzzle | null {
  return data?.puzzles.find((p) => p.group === group && p.map === map) ?? null
}

export function startOrientations(p: RotGatePuzzle): number[] {
  return p.gates.map((g) => g.orient)
}

// Un bras est-il là où la case touchée le suppose ? `arm` : 2 x bras (0 nord, 1 est, 2 sud, 3 ouest dans la porte non tournée) + longueur.
function hasArm(data: RotGateData, shape: number, orient: number, arm: number): boolean {
  const side = (Math.floor(arm / 2) - orient + 4) % 4
  return data.layout[shape * 8 + side * 2 + (arm % 2)] === 1
}

// Le quart de tour est possible si aucune case traversée par un bras n'est un mur (valeur 1 de la carte).
function canTurn(data: RotGateData, p: RotGatePuzzle, orient: number[], i: number, clockwise: boolean, blocked: (x: number, y: number) => boolean): boolean {
  const pos = clockwise ? data.cw : data.acw
  const g = p.gates[i]
  for (let a = 0; a < 4; a++)
    for (let j = 0; j < 2; j++) {
      if (!data.layout[g.shape * 8 + a * 2 + j]) continue
      const k = 2 * ((orient[i] + a) % 4) + j
      if (blocked(g.x + pos[k * 2], g.y + pos[k * 2 + 1])) return false
    }
  return true
}

// Le joueur va entrer dans la case (x, y) en allant vers `dir` : renvoie s'il est arrêté, et la porte qui tourne le cas échéant
// (alors `orient` est déjà mis à jour et le joueur passe).
export function gateStep(data: RotGateData, p: RotGatePuzzle, orient: number[], dir: GateDir, x: number, y: number, blocked: (x: number, y: number) => boolean): { stop: boolean; turn?: GateTurn } {
  const table = data.rot[DIR_INDEX[dir]]
  for (let i = 0; i < p.gates.length; i++) {
    const g = p.gates[i]
    if (x < g.x - 2 || x > g.x + 1 || y < g.y - 2 || y > g.y + 1) continue
    const info = table[(y - g.y + 2) * 4 + (x - g.x + 2)]
    if (info === 255 || !hasArm(data, g.shape, orient[i], info & 15)) continue
    const clockwise = info >> 4 === 2
    if (!canTurn(data, p, orient, i, clockwise, blocked)) return { stop: true }
    orient[i] = (orient[i] + (clockwise ? 1 : 3)) % 4
    return { stop: false, turn: { gate: i, clockwise } }
  }
  return { stop: false }
}
