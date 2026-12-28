// Fouille du Souterrain (pur) : mur de 13 x 10 cases, terre, objets enfouis, pic et marteau, solidité.
// Règles d'après la console (supposé : décompilation) ; les objets, formes et chances sont lus dans la ROM.

export const DIG_W = 13
export const DIG_H = 10
export const DIG_WALL = 196
export const DIG_DAMAGE = { pick: 4, hammer: 8 }
export const DIG_ROCK_ID = 60 // à partir de là, des rochers ; 1 à 10 : sphères
export const isSphere = (id: number): boolean => id >= 1 && id <= 10
const PLATE_FIRST = 44
const PLATE_LAST = 59

export interface DigRecord {
  id: number // numéro d'objet enfoui
  weights: [number, number, number, number] // ID impair, ID pair, puis les mêmes avec le {#Dex} national
  w: number // largeur et hauteur en cases
  h: number
  shape: string | null // w*h caractères, 'o' = trou ; null = rectangle plein
  sprite: number // fichiers de l'archive des images
  pal: number
}
export interface DigObject { rec: number; x: number; y: number }
export interface DigBoard {
  objects: DigObject[] // les trésors d'abord, puis les rochers
  treasures: number
  grid: number[] // par case : rang + 1 de l'objet, 0 = rien
  dirt: number[] // 0 (dégagé) à 6
  wall: number
}
export type Rand = (n: number) => number // entier de 0 à n-1

export const solidAt = (r: DigRecord, x: number, y: number): boolean => !r.shape || r.shape[y * r.w + x] !== 'o'

function place(b: DigBoard, records: DigRecord[], rec: number, x: number, y: number): boolean {
  const r = records[rec]
  if (b.objects.length >= 8 || x + r.w > DIG_W || y + r.h > DIG_H) return false
  const cells: number[] = []
  for (let j = 0; j < r.h; j++)
    for (let i = 0; i < r.w; i++) if (solidAt(r, i, j)) cells.push((y + j) * DIG_W + x + i)
  if (cells.some((c) => b.grid[c])) return false
  b.objects.push({ rec, x, y })
  for (const c of cells) b.grid[c] = b.objects.length
  return true
}

/** Terre : 2 partout, des taches à 4 puis, par-dessus celles-ci seulement, des taches à 6. */
function soil(rand: Rand): number[] {
  const dirt = new Array<number>(DIG_W * DIG_H).fill(2)
  const patch = (size: number, level: number, inside: (i: number, j: number) => boolean, needs: number): void => {
    const x = rand(DIG_W + size) - size
    const y = rand(DIG_H + size) - size
    const cells: number[] = []
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++)
        if (inside(i, j) && x + i >= 0 && y + j >= 0 && x + i < DIG_W && y + j < DIG_H) cells.push((y + j) * DIG_W + x + i)
    if (cells.every((c) => dirt[c] >= needs)) for (const c of cells) dirt[c] = level
  }
  const corner = (i: number, j: number, size: number, cut: number): boolean => Math.min(i, size - 1 - i) + Math.min(j, size - 1 - j) >= cut
  for (let n = 0; n < 10; n++) patch(8, 4, (i, j) => corner(i, j, 8, 2), 0)
  for (let n = 0; n < 15; n++) patch(5, 6, (i, j) => corner(i, j, 5, 1), 4)
  return dirt
}

export interface DigOptions {
  first: boolean // toute première fouille : 3 trésors, aucun rocher
  odd: boolean // numéro de dresseur impair
  national: boolean
  plates: ReadonlySet<number> // plaques déjà sorties
}

export function newBoard(records: DigRecord[], o: DigOptions, rand: Rand): DigBoard {
  const b: DigBoard = { objects: [], treasures: 0, grid: new Array<number>(DIG_W * DIG_H).fill(0), dirt: soil(rand), wall: DIG_WALL }
  const column = (o.national ? 2 : 0) + (o.odd ? 0 : 1)
  const weight = (r: DigRecord): number =>
    r.id >= DIG_ROCK_ID || (r.id >= PLATE_FIRST && r.id <= PLATE_LAST && (o.plates.has(r.id) || b.objects.some((p) => records[p.rec].id === r.id))) ? 0 : r.weights[column]
  const count = o.first ? 3 : 2 + rand(3)
  for (let tries = 0; b.objects.length < count && tries < 2000; tries++) {
    let n = rand(records.reduce((s, r) => s + weight(r), 0))
    const rec = records.findIndex((r) => (n -= weight(r)) < 0)
    if (rec >= 0) place(b, records, rec, rand(DIG_W), rand(DIG_H))
  }
  b.treasures = b.objects.length
  const rocks = records.flatMap((r, i) => (r.id >= DIG_ROCK_ID ? [i] : []))
  if (!o.first && rocks.length) for (let n = 0; n < 100; n++) place(b, records, rocks[rand(rocks.length)], rand(DIG_W), rand(DIG_H))
  return b
}

/** Trésors entièrement dégagés (rang dans `objects`). */
export function uncovered(b: DigBoard): number[] {
  return Array.from({ length: b.treasures }, (_, k) => k).filter((k) => b.grid.every((o, c) => o !== k + 1 || b.dirt[c] === 0))
}

export interface DigHit {
  rock: boolean // le coup a touché un rocher
  item: boolean // le coup a mis à nu une case de trésor
  end: 'all' | 'collapse' | null
}

export function hit(b: DigBoard, x: number, y: number, hammer: boolean): DigHit | null {
  if (x < 0 || y < 0 || x >= DIG_W || y >= DIG_H || b.wall <= 0 || uncovered(b).length === b.treasures) return null
  const dig = (i: number, j: number, n: number): void => {
    if (i >= 0 && j >= 0 && i < DIG_W && j < DIG_H) b.dirt[j * DIG_W + i] = Math.max(0, b.dirt[j * DIG_W + i] - n)
  }
  dig(x, y, 2)
  const at = y * DIG_W + x
  const found = b.dirt[at] === 0 ? b.grid[at] : 0
  const rock = found > b.treasures
  if (!rock) {
    if (hammer) for (const [i, j] of [[1, 1], [-1, -1], [-1, 1], [1, -1]]) dig(x + i, y + j, 1)
    for (const [i, j] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) dig(x + i, y + j, hammer ? 2 : 1)
  }
  b.wall = Math.max(0, b.wall - (hammer ? DIG_DAMAGE.hammer : DIG_DAMAGE.pick))
  const all = uncovered(b).length === b.treasures
  return { rock, item: found > 0 && !rock, end: all ? 'all' : b.wall === 0 ? 'collapse' : null }
}

/** Taille d'une sphère sortie (elle dépend de la solidité restante). */
export function sphereSize(id: number, wall: number, rand: Rand): number {
  const plain = id === 1 || id === 2 || id === 6 || id === 7 // Prisme et Pâle
  return (plain ? 1 : 1 + rand(4)) + (id >= 6 ? 10 : 0) + Math.floor(wall / Math.floor(DIG_WALL / 5)) + (wall ? 5 : 0)
}

/** Points à fouiller d'un bloc (32 x 32) : des murs touchant le sol, groupés autour d'un point. */
export function wallSpots(blocked: boolean[], rand: Rand): number[] {
  const ok = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x > 31 || y > 31 || !blocked[y * 32 + x]) return false
    return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([i, j]) => x + i >= 0 && y + j >= 0 && x + i < 32 && y + j < 32 && !blocked[(y + j) * 32 + x + i])
  }
  const walls = blocked.flatMap((_, c) => (ok(c % 32, Math.floor(c / 32)) ? [c] : []))
  if (!walls.length) return []
  const centre = walls[rand(walls.length)]
  const out = new Set<number>()
  const count = 6 + rand(6)
  for (let n = 0; n < count; n++)
    for (let t = 0; t < 100; t++) {
      const x = (centre % 32) + rand(20) - 10
      const y = Math.floor(centre / 32) + rand(20) - 10
      if (ok(x, y) && !out.has(y * 32 + x)) {
        out.add(y * 32 + x)
        break
      }
    }
  return [...out]
}

// Échanges fenêtre <-> principal : les gains sont décidés par le principal.
export type UnderRequest =
  | { op: 'radar'; group: number; index: number; x: number; y: number }
  | { op: 'dig'; group: number; index: number; x: number; y: number }
  | { op: 'hit'; x: number; y: number; hammer: boolean }
  | { op: 'bag' }
  | { op: 'bury'; group: number; index: number; slot: number; x: number; y: number }
  | { op: 'step'; group: number; index: number; x: number; y: number }

export interface DigFrame { png: string; x: number; y: number; ms: number }
export interface DigArt {
  back: string // images en data URL
  crack: string // bande fissurée en entier, découpée selon la solidité
  crackEnd: DigFrame[] // bout de la fissure : une image par animation
  buttons: { hammer: [string, string]; pick: [string, string] } // [relâché, enfoncé]
  dirt: string[] // 7 niveaux
  anims: DigFrame[][]
  sounds: Record<'pick' | 'hammer' | 'rock' | 'found' | 'shine' | 'collapse' | 'done', number>
}
export interface DigStart {
  art: DigArt
  items: { png: string; x: number; y: number }[] // trésors puis rochers, en pixels
  dirt: number[]
  wall: number
  intro: string[] // phrases dites à l'ouverture
}
export interface DigStep {
  dirt: number[]
  wall: number
  rock: boolean
  item: boolean
  shine: number[] // trésors qui viennent d'être entièrement dégagés
  end: 'all' | 'collapse' | null
  messages: string[] // à la fin : ce qui est obtenu
}
export interface UnderRadar {
  spots: { x: number; y: number }[] // cases du bloc
  question: string
  ping: string
  sparkle: DigFrame[]
  sound: number
  talk?: string[] // marchand ou sphère déterrée : on le dit, sans radar
}
export interface UnderBag { spheres: { name: string; desc: string; png: string }[] }
export interface UnderSaid { lines: string[] }
export interface UnderTrap { message: string; dir: 'up' | 'right' | 'down' | 'left' | null; tiles: number; stun: number }
export type UnderReply = UnderRadar | DigStart | DigStep | UnderBag | UnderSaid | UnderTrap | null
