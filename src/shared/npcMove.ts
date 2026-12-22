import type { Direction } from './maps'

// Types de mouvement des PNJ (octet de l'événement dans la ROM ; valeurs vérifiées : l'infirmière a toujours le type 8).
// 0 immobile · 1 regarde autour · 2 se promène · 3 haut/bas · 5 gauche/droite · 7 à 10 immobile tourné vers le haut,
// le bas, la gauche, la droite. Types suivants (numérotation vérifiée : les tables de 4 directions des séquences sont
// dans la ROM à 0x3A0604, dans l'ordre des types 0x1D à 0x34 ; les ranges des types 0x19 à 0x1C sont verticales / horizontales) :
// 0x0D à 0x16 se tournent au hasard parmi 2 ou 3 directions · 0x17 / 0x18 tournent sur place (anti-horaire / horaire) ·
// 0x19 à 0x1C font des allers-retours (haut/bas, bas/haut, gauche/droite, droite/gauche) · 0x1D à 0x34 marchent une séquence
// de 4 directions en boucle. Les autres types (copie du joueur, déguisements...) restent immobiles.
export type NpcMode = 'still' | 'look' | 'wander' | 'turnset' | 'rotate' | 'patrol' | 'sequence'

export interface NpcBehavior {
  mode: NpcMode
  facing: Direction // direction au départ
  horizontal: boolean // peut se déplacer à gauche / à droite
  vertical: boolean // peut se déplacer en haut / en bas
  dirs?: Direction[] // turnset : directions possibles ; rotate : cycle de 4 ; sequence : les 4 pas
}

// État d'exécution d'un PNJ qui suit un motif (indice dans le cycle, sens d'un aller-retour).
export interface NpcRun {
  idx: number
  dir: Direction
}

export function startRun(b: NpcBehavior): NpcRun {
  return { idx: 0, dir: b.facing }
}

// Codes de direction de la ROM (tables de séquences) : 1 bas, 2 haut, 3 gauche, 4 droite.
const CODE: Direction[] = ['down', 'down', 'up', 'left', 'right']
// Les 24 permutations des types 0x1D à 0x34, dans l'ordre de la ROM (relevé à 0x3A0604 ; la 7e, 1234, a sa table ailleurs).
const SEQUENCES = [
  '2431', '4312', '1243', '3124', '2341', '3412', '1234', '4123', '3214', '2143', '4321', '1432',
  '4213', '2134', '3421', '1342', '2314', '1423', '3142', '4231', '2413', '1324', '3241', '4132'
]
// Types 0x0D à 0x16 : directions possibles (la première = direction de départ).
const FACE_SETS: Record<number, string> = {
  0x0d: '12', 0x0e: '34', 0x0f: '23', 0x10: '24', 0x11: '13', 0x12: '14', 0x13: '123', 0x14: '124', 0x15: '234', 0x16: '134'
}
const codes = (s: string): Direction[] => [...s].map((c) => CODE[Number(c)])

const FIXED: Record<number, Direction> = { 7: 'up', 8: 'down', 9: 'left', 10: 'right' }

export function behaviorOf(movement: number): NpcBehavior {
  // 0x100-0x10F : dresseurs cachés de Sinnoh (stepFxRules), immobiles tournés vers leur sens
  if (movement >= 0x100 && movement < 0x110) return { mode: 'still', facing: (['up', 'down', 'left', 'right'] as const)[movement % 4], horizontal: false, vertical: false }
  const fixed = FIXED[movement]
  if (fixed) return { mode: 'still', facing: fixed, horizontal: false, vertical: false }
  // 0x40-0x4B (même numérotation Rouge Feu / Émeraude) : marche, trot, course sur place (bas, haut, gauche, droite) : immobiles tournés
  if (movement >= 0x40 && movement <= 0x4b) {
    const k = (movement - 0x40) % 4
    return { mode: 'still', facing: (['down', 'up', 'left', 'right'] as Direction[])[k], horizontal: false, vertical: false }
  }
  switch (movement) {
    case 1:
      return { mode: 'look', facing: 'down', horizontal: false, vertical: false }
    case 2:
      return { mode: 'wander', facing: 'down', horizontal: true, vertical: true }
    case 3:
    case 4:
      return { mode: 'wander', facing: 'down', horizontal: false, vertical: true }
    case 5:
    case 6:
      return { mode: 'wander', facing: 'left', horizontal: true, vertical: false }
    case 0x17: // tourne sur place : haut, gauche, bas, droite
      return { mode: 'rotate', facing: 'up', horizontal: false, vertical: false, dirs: ['up', 'left', 'down', 'right'] }
    case 0x18: // haut, droite, bas, gauche
      return { mode: 'rotate', facing: 'up', horizontal: false, vertical: false, dirs: ['up', 'right', 'down', 'left'] }
    case 0x19:
    case 0x1a:
      return { mode: 'patrol', facing: movement === 0x19 ? 'up' : 'down', horizontal: false, vertical: true }
    case 0x1b:
    case 0x1c:
      return { mode: 'patrol', facing: movement === 0x1b ? 'left' : 'right', horizontal: true, vertical: false }
    default:
      if (FACE_SETS[movement]) {
        const dirs = codes(FACE_SETS[movement])
        return { mode: 'turnset', facing: dirs[0], horizontal: false, vertical: false, dirs }
      }
      if (movement >= 0x1d && movement <= 0x34) {
        const dirs = codes(SEQUENCES[movement - 0x1d])
        return { mode: 'sequence', facing: dirs[0], horizontal: true, vertical: true, dirs }
      }
      return { mode: 'still', facing: 'down', horizontal: false, vertical: false }
  }
}

const DELTA: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

// La case visée reste dans la zone de promenade (portée en cases, autour de la case de départ) ?
// `range` : octet de la ROM, bas = portée horizontale, haut = portée verticale.
export function withinRange(home: { x: number; y: number }, x: number, y: number, dir: Direction, range: number): boolean {
  const [dx, dy] = DELTA[dir]
  const rx = range & 0x0f
  const ry = range >> 4
  return Math.abs(x + dx - home.x) <= rx && Math.abs(y + dy - home.y) <= ry
}

export type NpcAction = { kind: 'turn'; dir: Direction } | { kind: 'step'; dir: Direction }

// Choisit la prochaine action d'un PNJ (`rng` renvoie un nombre entre 0 et 1).
export function nextAction(b: NpcBehavior, rng: () => number, run?: NpcRun): NpcAction | null {
  const all: Direction[] = ['up', 'down', 'left', 'right']
  if (b.mode === 'turnset' && b.dirs) return { kind: 'turn', dir: b.dirs[Math.floor(rng() * b.dirs.length)] }
  if (b.mode === 'rotate' && b.dirs) {
    const r = run ?? startRun(b)
    r.idx = (r.idx + 1) % b.dirs.length
    return { kind: 'turn', dir: b.dirs[r.idx] }
  }
  if (b.mode === 'patrol') return { kind: 'step', dir: (run ?? startRun(b)).dir }
  if (b.mode === 'sequence' && b.dirs) return { kind: 'step', dir: b.dirs[(run ?? startRun(b)).idx % b.dirs.length] }
  if (b.mode === 'look') return { kind: 'turn', dir: all[Math.floor(rng() * 4)] }
  if (b.mode === 'wander') {
    const dirs = all.filter((d) => (d === 'up' || d === 'down' ? b.vertical : b.horizontal))
    return { kind: 'step', dir: dirs[Math.floor(rng() * dirs.length)] }
  }
  return null
}

// Attente avant la prochaine action, en millisecondes.
export function nextDelayMs(b: NpcBehavior, rng: () => number): number {
  if (b.mode === 'patrol') return 60 // marche sans s'arrêter
  if (b.mode === 'sequence') return 150
  return b.mode === 'look' || b.mode === 'turnset' || b.mode === 'rotate' ? 800 + rng() * 1600 : 600 + rng() * 1800
}

// Après une tentative de pas (`moved` faux = case bloquée ou hors de la zone) : un aller-retour fait demi-tour,
// une séquence passe au pas suivant dans tous les cas.
export function afterStep(b: NpcBehavior, run: NpcRun, moved: boolean): void {
  if (b.mode === 'patrol' && !moved) run.dir = oppositeOf(run.dir)
  else if (b.mode === 'sequence' && b.dirs) run.idx = (run.idx + 1) % b.dirs.length
}

export function oppositeOf(d: Direction): Direction {
  return d === 'up' ? 'down' : d === 'down' ? 'up' : d === 'left' ? 'right' : 'left'
}

// Image d'une feuille de PNJ : 9 images (face, dos, côté, puis deux de marche par direction) ; moins = image fixe.
const STAND: Record<Direction, number> = { down: 0, up: 1, left: 2, right: 2 }
const WALK: Record<Direction, [number, number]> = { down: [3, 4], up: [5, 6], left: [7, 8], right: [7, 8] }

// Planche à 7 images (Émeraude : Quinty Plump, table d'animations à part) : face 0, dos 1, côté 2, puis marche bas 3, haut 4, côté 5 et 6
// (bas et haut : la même image 3 / 4, retournée un pas sur deux).
const WALK7: Record<Direction, [number, number]> = { down: [3, 3], up: [4, 4], left: [5, 6], right: [5, 6] }
export function flipsWalk(frames: number, dir: Direction, walk: 0 | 1 | null): boolean {
  return frames === 7 && walk === 1 && (dir === 'down' || dir === 'up')
}

export function frameFor(frames: number, dir: Direction, walk: 0 | 1 | null): number {
  if (frames === 7) return walk === null ? STAND[dir] : WALK7[dir][walk]
  let f = STAND[dir]
  if (walk !== null && frames >= 9) f = WALK[dir][walk]
  return f >= frames ? 0 : f
}

// Type « invisible » (Kecleon, objets à examiner...) : rien n'est dessiné, mais la case reste occupée et on peut
// parler au personnage ; un script le fait apparaître (actions « visible »). Même numéro en Rouge Feu et Émeraude.
export const INVISIBLE_MOVEMENT = 0x4c
export const npcAlpha = (movement: number): number => (movement === INVISIBLE_MOVEMENT ? 0 : 1)
