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

// Orientations rangées dans la partie : comme le jeu, une partie rechargée les garde ; sortir de la carte les remet au départ.
export interface RotGateSpots { group: number; map: number; orient: number[] }

const validOrient = (o: unknown): o is number[] => Array.isArray(o) && o.length > 0 && o.length <= 32 && o.every((v) => Number.isInteger(v) && v >= 0 && v <= 3)

export function cleanRotGates(v: RotGateSpots | undefined): RotGateSpots | undefined {
  return v && typeof v === 'object' && Number.isInteger(v.group) && Number.isInteger(v.map) && validOrient(v.orient) ? v : undefined
}

// Orientations à l'arrivée sur la carte. Partie enregistrée au milieu de l'arène sans ses portes (avant la 0.8.11) : on prend
// celles d'un trajet possible de l'entrée jusqu'au joueur, sinon il peut rester enfermé derrière une porte revenue au départ.
export function arrivalOrientations(data: RotGateData, p: RotGatePuzzle, saved: RotGateSpots | undefined, at: { x: number; y: number } | undefined, grid: { width: number; height: number; collision: number[]; entries: { x: number; y: number }[] }): number[] {
  const kept = cleanRotGates(saved)
  if (kept && kept.group === p.group && kept.map === p.map && kept.orient.length === p.gates.length) return [...kept.orient]
  const start = startOrientations(p)
  if (!at || grid.entries.some((e) => e.x === at.x && e.y === at.y)) return start
  return walkTo(data, p, start, at, grid) ?? start
}

const STEPS: [GateDir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]
const MAX_STATES = 400000

function walkTo(data: RotGateData, p: RotGatePuzzle, start: number[], at: { x: number; y: number }, grid: { width: number; height: number; collision: number[]; entries: { x: number; y: number }[] }): number[] | null {
  const coll = (x: number, y: number): number => (x < 0 || y < 0 || x >= grid.width || y >= grid.height ? 1 : grid.collision[y * grid.width + x])
  const key = (x: number, y: number, o: number[]): string => `${x},${y},${o.join('')}`
  const queue = grid.entries.map((e) => ({ x: e.x, y: e.y, o: start }))
  const seen = new Set(queue.map((q) => key(q.x, q.y, q.o)))
  for (let i = 0; i < queue.length && i < MAX_STATES; i++) {
    const q = queue[i]
    if (q.x === at.x && q.y === at.y) return q.o
    for (const [dir, dx, dy] of STEPS) {
      const x = q.x + dx
      const y = q.y + dy
      if (coll(x, y) !== 0) continue
      const o = [...q.o]
      if (gateStep(data, p, o, dir, x, y, (a, b) => coll(a, b) === 1).stop) continue
      const k = key(x, y, o)
      if (!seen.has(k)) {
        seen.add(k)
        queue.push({ x, y, o })
      }
    }
  }
  return null
}
