// Mécanismes des arènes de Sinnoh en 2D : l'état du mécanisme change la collision de la carte (règles relevées
// dans la ROM : tables lues par main/nds/gen4/gen4GymData, rien n'est recopié ici).
import type { GymLamp } from './gymLamp'
import type { GymArt } from './sinnohGymArt'

export type Cell = [number, number]

/** Bouton rond de Rivamar : objet du terrain (place en pixels de la carte, hauteur `h`). */
export interface GymSwitch {
  piece: string
  x: number
  z: number
  h: number
}

export interface GymGear { piece: string; x: number; y: number; z: number; turn: number; reverse: boolean; vertical: boolean }

export type GymData = GymMechanism & { art?: GymArt; presses?: [string, number][] } // cases « x,y » à bouton

export type GymMechanism =
  | { kind: 'eterna'; clock: string[]; fountain: string; jumps: ([number, number, boolean] | null)[]; times: [number, number][] }
  | { kind: 'pastoria'; buttons: [number, number, number][]; heights: number[]; kinds: number[] } // case et niveau d'eau (0 bas, 1 moyen, 2 haut) ; hauteur et sorte de chaque case
  | { kind: 'veilstone'; table: string; bags: Cell[]; tires: Cell[] }
  | { kind: 'canalave'; floors: string[]; platforms: { a: [number, number, number]; b: [number, number, number]; inB: boolean; model?: number }[]; people: [number, number][] }
  | { kind: 'sunyshore'; room: number; entrance: number; regions: [number, number, number, number][]; states: number[][]; gears: GymGear[]; switches: GymSwitch[] }
  | { kind: 'snowpoint'; balls: [number, number, number][]; slopes: number[]; width: number } // boule : personnage, case
  | { kind: 'hearthome'; doors: Cell[]; clues: Cell[]; lamp?: GymLamp } // clues : cases où l'indice peut se trouver

export interface GymState {
  level: number // horloge (0-4), niveau d'eau, rotation ou étage
  bags: Cell[]
  tires: Cell[]
  inB: boolean[] // position de chaque plateforme
  broken: number[] // boules de neige cassées
  speed: number // élan sur la glace (0 à 3)
  clue?: Cell // Unionpolis : case de l'indice
}

export interface Mark { x: number; y: number; w: number; h: number; kind: 'sol' | 'mur' | 'sac' | 'pneus' | 'plateforme' | 'eau' }

export const GYM_STEPS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const SIZE = 32
const CLOCK_X = 5 // coin du cadran dans la salle
const CLOCK_Y = 7
const FOUNTAIN_Y = 19
// Verchamps, règles de la console. L'eau arrête le joueur dès qu'elle dépasse le sol d'une case de bassin (0x59) ;
// ailleurs (ponts de bois flottants) elle le porte. Un passage (0x56 à 0x58) ne se prend que depuis sa propre hauteur.
// Un pas est refusé à partir de 20 unités de dénivelé. Une hauteur d'étage (0, 32, 64) devient l'« élévation »
// 3, 5 ou 7 de la carte ; 0 = rampe.
const POOL = 0x59
export const GYM_GATES: Record<number, number> = { 0x56: 0, 0x57: 32, 0x58: 64 }
export const GYM_WATER = 32 // montée de l'eau par niveau
const CLIFF = 20
const ELEVATION = [3, 5, 7]

const same = (p: Cell, x: number, y: number): boolean => p[0] === x && p[1] === y

/** État à l'entrée dans la salle ; `saved` = horloge gardée d'une visite à l'autre, `entryY` = ligne d'arrivée. */
export function gymInit(data: GymData, saved = 0, entryY = 0): GymState {
  const s: GymState = { level: 0, bags: [], tires: [], inB: [], broken: [], speed: 0 }
  if (data.kind === 'eterna') s.level = Math.min(4, saved)
  if (data.kind === 'pastoria') s.level = 1
  if (data.kind === 'sunyshore') s.level = entryY === data.entrance ? 0 : 2 - data.room
  if (data.kind === 'veilstone') {
    s.bags = data.bags.map((c) => [c[0], c[1]])
    s.tires = data.tires.map((c) => [c[0], c[1]])
  }
  if (data.kind === 'canalave') s.inB = data.platforms.map((p) => p.inB)
  return s
}

/** Unionpolis : les portes du fond autres que la bonne (`s.level`) ramènent à l'entrée. */
export function gymDoors<W extends { x: number; y: number; warpId: number }>(data: GymData, s: GymState, warps: W[]): W[] {
  if (data.kind !== 'hearthome') return warps
  const back = warps.reduce((a, b) => (b.y > a.y ? b : a))
  return warps.map((w) => {
    const door = data.doors.findIndex(([x, y]) => x === w.x && y === w.y)
    return door < 0 || door === s.level ? w : { ...back, x: w.x, y: w.y, warpId: 1 }
  })
}

/** Pente sous les pieds dans une direction : -1 descend, 0 plat, 1 monte. */
export function gymSlope(data: GymData, x: number, y: number, dir: string): number {
  if (data.kind !== 'snowpoint') return 0
  const k = ['up', 'down', 'left', 'right'].indexOf(dir)
  return (Math.floor((data.slopes[y * data.width + x] ?? 40) / 3 ** k) % 3) - 1
}

const BACK: Record<string, string> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/**
 * Frimapic, arrivée sur une case de glace en allant vers `dir` : avec de l'élan la boule de neige de devant casse,
 * monter freine (sans élan on redescend), descendre accélère. `free` dit si une case se laisse prendre, boules
 * déjà cassées comprises. `dir` null : on s'arrête.
 */
export function gymIce(data: GymData, s: GymState, x: number, y: number, dir: string, free: (x: number, y: number, broken: number[]) => boolean): { state: GymState; dir: string | null; broke: number | null } {
  if (data.kind !== 'snowpoint') return { state: s, dir, broke: null }
  const [dx, dy] = GYM_STEPS[dir]
  const ball = s.speed >= 1 ? data.balls.find((b) => b[1] === x + dx && b[2] === y + dy && !s.broken.includes(b[0])) : undefined
  const broken = ball ? [...s.broken, ball[0]].sort((a, b) => a - b) : s.broken
  const to = (speed: number, next: string | null): { state: GymState; dir: string | null; broke: number | null } =>
    ({ state: { ...s, broken, speed }, dir: next, broke: ball ? ball[0] : null })
  const slope = gymSlope(data, x, y, dir)
  const back = BACK[dir]
  const open = (d: string): boolean => free(x + GYM_STEPS[d][0], y + GYM_STEPS[d][1], broken)
  if (!open(dir)) return slope > 0 && open(back) ? to(0, back) : to(0, null)
  if (slope > 0) return s.speed > 0 ? to(s.speed - 1, dir) : open(back) ? to(0, back) : to(0, null)
  return to(slope < 0 ? Math.min(3, s.speed + 1) : s.speed, dir)
}

/**
 * Durée d'une case de glace, en ms. La DS avance à 30 images par seconde : 4 images par case sans élan acquis,
 * 3 avec un cran, 2 à partir de deux ; 16 quand la pente renvoie le joueur en arrière.
 */
export const gymIceMs = (speed: number, turned: boolean): number => ((turned ? 16 : [4, 3, 2, 2][speed] ?? 2) * 1000) / 30

/** true : la case est fermée ; false : ouverte quoi qu'en dise la carte ; undefined : règle ordinaire. */
export function gymBlocked(data: GymData, s: GymState, x: number, y: number): boolean | undefined {
  if (x < 0 || y < 0) return undefined
  switch (data.kind) {
    case 'eterna': {
      const cx = x - CLOCK_X
      const cy = y - CLOCK_Y
      if (cx >= 0 && cx < 13 && cy >= 0 && cy < 13 && data.clock[s.level][cy * 13 + cx] === '1') return true
      return y === FOUNTAIN_Y && x >= 1 && x <= 21 && data.fountain[s.level * 21 + x - 1] === '1' ? true : undefined
    }
    case 'veilstone': return s.bags.some((p) => same(p, x, y)) || s.tires.some((p) => same(p, x, y)) ? true : undefined
    case 'canalave': return x < SIZE && y < SIZE ? data.floors[s.level][y * SIZE + x] === '1' : true
    case 'sunyshore':
      return data.states[s.level].some((i) => {
        const [rx, ry, w, h] = data.regions[i]
        return x >= rx && x < rx + w && y >= ry && y < ry + h
      }) ? true : undefined
    case 'pastoria': {
      const i = y * SIZE + x
      const water = s.level * GYM_WATER
      if (data.kinds[i] === POOL) return data.heights[i] < water ? true : undefined
      const gate = GYM_GATES[data.kinds[i]]
      return gate !== undefined && Math.max(data.heights[i], water) !== gate ? true : undefined
    }
    default: return undefined
  }
}

/** Verchamps : hauteur où l'on se tient sur chaque case, portée par l'eau (`water`, en unités du jeu). */
export function gymHeights(data: GymData, water: number): number[] | undefined {
  return data.kind === 'pastoria' ? data.heights.map((h) => Math.max(h, water)) : undefined
}

/** Hauteurs de la salle selon l'eau ; undefined : celles de la carte. */
export function gymElevations(data: GymData, s: GymState): number[] | undefined {
  return gymHeights(data, s.level * GYM_WATER)?.map((h) => (h % 32 ? 0 : ELEVATION[h / 32] ?? 0))
}

/** Bords infranchissables selon l'eau (codes de shared/tileWalls) ; undefined : ceux de la carte. */
export function gymWalls(data: GymData, s: GymState, width = SIZE): number[] | undefined {
  const at = gymHeights(data, s.level * GYM_WATER)
  return at?.map((h, i) => {
    const east = i % width < width - 1 && Math.abs(h - at[i + 1]) >= CLIFF
    const south = i + width < at.length && Math.abs(h - at[i + width]) >= CLIFF
    return east && south ? 7 : east ? 1 : south ? 4 : 0
  })
}

/** Saut par-dessus l'aiguille des heures (Vestigion) : la case visée et le sens conviennent. */
export function gymJump(data: GymData, s: GymState, x: number, y: number, dir: string): boolean {
  if (data.kind !== 'eterna') return false
  const j = data.jumps[s.level]
  return !!j && j[0] === x && j[1] === y && (dir === 'up' || dir === 'down') === j[2]
}

// Sac de frappe : cases de la table (1 mur, 2 pas de nord/sud, 3 pas d'est/ouest, 4 arrêt possible, 5 pas d'ouest).
function bagFlags(table: string, tires: Cell[], x: number, y: number, dir: string): { stop: boolean; pause: boolean; tire: number } {
  const here = table[y * SIZE + x]
  const [dx, dy] = GYM_STEPS[dir]
  const vertical = dy !== 0
  const closed = (here === '2' && vertical) || (here === '3' && !vertical) || (here === '5' && dir === 'left') || table[(y + dy) * SIZE + x + dx] === '1'
  const tire = tires.findIndex((p) => same(p, x + dx, y + dy))
  return { stop: closed || tire >= 0, pause: here === '4', tire }
}

/** Coup dans le sac de la case (x, y) : il file jusqu'à un obstacle ; une pile de pneus percutée tombe. */
export function gymPush(data: GymData, s: GymState, x: number, y: number, dir: string): { state: GymState; bag: number; length: number } | null {
  if (data.kind !== 'veilstone') return null
  const bag = s.bags.findIndex((p) => same(p, x, y))
  if (bag < 0) return null
  const [dx, dy] = GYM_STEPS[dir]
  let f = bagFlags(data.table, s.tires, x, y, dir)
  let length = 0
  let tires = s.tires
  if (!f.stop) {
    do {
      x += dx
      y += dy
      length++
      f = bagFlags(data.table, s.tires, x, y, dir)
    } while (!f.stop && !f.pause)
    if (f.tire >= 0) tires = tires.filter((_, i) => i !== f.tire)
  }
  return { state: { ...s, tires, bags: s.bags.map((p, i) => (i === bag ? [x, y] : p)) }, bag, length }
}

/** Arrivée sur une case : une plateforme de Joliberges emporte le joueur vers son autre position. */
export function gymStep(data: GymData, s: GymState, x: number, y: number): { state: GymState; to: Cell; plate: number } | null {
  if (data.kind !== 'canalave') return null
  const k = data.platforms.findIndex((p, i) => {
    const at = s.inB[i] ? p.b : p.a
    return at[0] === x && at[1] === y && at[2] === s.level
  })
  if (k < 0) return null
  const to = s.inB[k] ? data.platforms[k].a : data.platforms[k].b
  return { state: { ...s, level: to[2], inB: s.inB.map((v, i) => (i === k ? !v : v)) }, to: [to[0], to[1]], plate: k }
}

/** Bouton : couleur de la case (Verchamps), quart de tour (Rivamar : 0 = +1, 1 = -1, 2 = +2), horloge (Vestigion). */
export function gymPress(data: GymData, s: GymState, x: number, y: number, kind = 0): GymState {
  if (data.kind === 'pastoria') {
    const b = data.buttons.find((p) => p[0] === x && p[1] === y)
    return b ? { ...s, level: b[2] } : s
  }
  if (data.kind === 'sunyshore') return { ...s, level: (s.level + [1, 3, 2][kind]) % 4 }
  return data.kind === 'eterna' ? { ...s, level: Math.min(4, s.level + 1) } : s
}

/** Ce que la scène dessine par-dessus le décor pour montrer l'état du mécanisme. */
export function gymMarks(data: GymData, s: GymState, width = SIZE, height = SIZE): Mark[] {
  const out: Mark[] = []
  const one = (x: number, y: number, kind: Mark['kind']): number => out.push({ x, y, w: 1, h: 1, kind })
  if (data.kind === 'veilstone') {
    for (const [x, y] of s.tires) one(x, y, 'pneus')
    for (const [x, y] of s.bags) one(x, y, 'sac')
  } else if (data.kind === 'sunyshore') {
    for (const i of data.states[s.level]) {
      const [x, y, w, h] = data.regions[i]
      out.push({ x, y, w, h, kind: 'mur' })
    }
  } else if (data.kind === 'canalave') {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (data.floors[s.level][y * SIZE + x] === '0') one(x, y, 'sol')
    data.platforms.forEach((p, i) => {
      const at = s.inB[i] ? p.b : p.a
      if (at[2] === s.level) one(at[0], at[1], 'plateforme')
    })
  } else if (data.kind === 'eterna') {
    // les aiguilles : ce qui reste praticable sur le cadran, et la case d'où on saute l'aiguille des heures
    for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) if (data.clock[s.level][y * 13 + x] === '0') one(x + CLOCK_X, y + CLOCK_Y, 'sol')
    const j = data.jumps[s.level]
    if (j) one(j[0], j[1], 'plateforme')
  } else if (data.kind === 'pastoria') {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const kind = data.kinds[y * width + x]
        if (data.heights[y * width + x] >= s.level * GYM_WATER) continue
        if (kind === POOL) one(x, y, 'eau')
        else if (kind === 0) one(x, y, 'plateforme') // pont flottant
      }
  }
  return out
}
