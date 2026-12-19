// Énigmes de Regirock, Regice et Registeel (Émeraude) : cases, attaques et drapeaux de la ROM (braille_puzzles.c : lecture seule).
// Les cartes (groupe 24) : Ruines du Désert 6, Grotte de l'Île 67, Tombe Ancestrale 68, Chambre scellée (salle du fond) 71.
import { EM_SPECIAL_ONLY } from './specialMap'

const SYSTEM_FLAGS = 0x860
export const FLAG_BRAILLE_DIG = SYSTEM_FLAGS + 0x4f
export const FLAG_REGIROCK_PUZZLE = SYSTEM_FLAGS + 0x50
export const FLAG_REGICE_PUZZLE = SYSTEM_FLAGS + 0x51
export const FLAG_REGISTEEL_PUZZLE = SYSTEM_FLAGS + 0x52
export const FLAG_REGI_DOORS_OPENED = 0xe4
export const FLAG_TEMP_STARTED = 2 // FLAG_TEMP_2 : le joueur a lu le message de la Grotte de l'Île
export const FLAG_TEMP_FAILED = 3 // FLAG_TEMP_3 : mauvaise case, il faut relire le message
export const VAR_REGICE_STEPS = [0x403b, 0x403c, 0x403d]

export const EM_REGICE_PUZZLE = EM_SPECIAL_ONLY + 498 // ShouldDoBrailleRegicePuzzle
export const EM_RELICANTH_WAILORD = EM_SPECIAL_ONLY + 282 // CheckRelicanthWailord
export const EM_SHAKE_LONG = EM_SPECIAL_ONLY + 307 // DoSealedChamberShakingEffect_Long
export const EM_SHAKE_SHORT = EM_SPECIAL_ONLY + 317 // DoSealedChamberShakingEffect_Short
export const REGI_SPECIALS = [EM_REGICE_PUZZLE, EM_RELICANTH_WAILORD, EM_SHAKE_LONG, EM_SHAKE_SHORT]

export const MAP_GROUP = 24
export const MAP_DESERT_RUINS = 6
export const MAP_ISLAND_CAVE = 67
export const MAP_ANCIENT_TOMB = 68
export const MAP_SEALED_OUTER = 71

// Cases du tour de la Grotte de l'Île (36 cases, dans l'ordre : un bit par case sur 3 variables de 16 bits)
const LAP: [number, number][] = [
  [4, 21], [5, 21], [6, 21], [7, 21], [8, 21], [9, 21], [10, 21], [11, 21], [12, 21], [12, 22], [12, 23], [13, 23], [13, 24], [13, 25], [13, 26], [13, 27], [12, 27], [12, 28],
  [4, 29], [5, 29], [6, 29], [7, 29], [8, 29], [9, 29], [10, 29], [11, 29], [12, 29], [4, 28], [4, 27], [3, 27], [3, 26], [3, 25], [3, 24], [3, 23], [4, 23], [4, 22]
]
export const REGICE_WALL: [number, number] = [8, 21] // le joueur revient devant le mur du fond

// Mur ouvert : 3 cases du haut puis 3 du bas ; seule la case du milieu en bas se traverse
const OPEN_IDS = { topLeft: 0x22a, topMid: 0x22b, topRight: 0x22c, bottomLeft: 0x232, bottomMid: 0x233, bottomRight: 0x234 }
export function openedWall(x0: number, y0: number): { x: number; y: number; id: number; impassable: boolean }[] {
  const o = OPEN_IDS
  return [
    { x: x0, y: y0, id: o.topLeft, impassable: true },
    { x: x0 + 1, y: y0, id: o.topMid, impassable: true },
    { x: x0 + 2, y: y0, id: o.topRight, impassable: true },
    { x: x0, y: y0 + 1, id: o.bottomLeft, impassable: true },
    { x: x0 + 1, y: y0 + 1, id: o.bottomMid, impassable: false },
    { x: x0 + 2, y: y0 + 1, id: o.bottomRight, impassable: true }
  ]
}

export interface PuzzleEffect {
  flag: number
  tiles: { x: number; y: number; id: number; impassable: boolean }[]
}
export type PuzzleMove = 'dig' | 'rocksmash' | 'flash'
// Numéros des attaques dans la ROM (Creusement 91, Flash 148, Éclate-Roc 249) ; l'écran Équipe parle en identifiants
export const PUZZLE_MOVE_NUM: Record<PuzzleMove, number> = { dig: 91, flash: 148, rocksmash: 249 }

// Attaque utilisée hors combat à telle case de telle carte : ouvre-t-elle un mur ? (ShouldDoBraille...Effect de la ROM)
export function fieldMovePuzzle(move: string, group: number, map: number, x: number, y: number, has: (flag: number) => boolean): PuzzleEffect | null {
  if (group !== MAP_GROUP) return null
  if (move === 'dig' && map === MAP_SEALED_OUTER && !has(FLAG_BRAILLE_DIG) && y === 3 && x >= 9 && x <= 11) return { flag: FLAG_BRAILLE_DIG, tiles: openedWall(9, 1) }
  if (move === 'rocksmash' && map === MAP_DESERT_RUINS && !has(FLAG_REGIROCK_PUZZLE) && y === 23 && x >= 5 && x <= 7) return { flag: FLAG_REGIROCK_PUZZLE, tiles: openedWall(7, 19) }
  if (move === 'flash' && map === MAP_ANCIENT_TOMB && !has(FLAG_REGISTEEL_PUZZLE) && x === 8 && y === 25) return { flag: FLAG_REGISTEEL_PUZZLE, tiles: openedWall(7, 19) }
  return null
}
export const regiceOpening = (): PuzzleEffect => ({ flag: FLAG_REGICE_PUZZLE, tiles: openedWall(7, 19) })

export interface FlagAccess {
  has(flag: number): boolean
  set(flag: number, on: boolean): void
}
// ShouldDoBrailleRegicePuzzle : à chaque pas dans la Grotte de l'Île, une case du tour de plus ; une case hors du tour = échec ;
// le tour fini et le joueur de retour devant le mur = VRAI (le mur s'ouvre).
export function regicePuzzleStep(group: number, map: number, x: number, y: number, vars: Record<number, number>, f: FlagAccess): boolean {
  if (group !== MAP_GROUP || map !== MAP_ISLAND_CAVE) return false
  if (f.has(FLAG_REGICE_PUZZLE) || !f.has(FLAG_TEMP_STARTED) || f.has(FLAG_TEMP_FAILED)) return false
  const i = LAP.findIndex(([cx, cy]) => cx === x && cy === y)
  if (i < 0) {
    f.set(FLAG_TEMP_FAILED, true)
    f.set(FLAG_TEMP_STARTED, false)
    return false
  }
  const v = VAR_REGICE_STEPS[Math.floor(i / 16)]
  vars[v] = ((vars[v] ?? 0) | (1 << (i % 16))) & 0xffff
  if ((vars[VAR_REGICE_STEPS[0]] ?? 0) !== 0xffff || (vars[VAR_REGICE_STEPS[1]] ?? 0) !== 0xffff || (vars[VAR_REGICE_STEPS[2]] ?? 0) !== 0xf) return false
  return x === REGICE_WALL[0] && y === REGICE_WALL[1]
}
// Faut-il appeler regicePuzzleStep à chaque pas ? (seulement dans la Grotte de l'Île, énigme commencée)
export const regiceWatching = (group: number, map: number, has: (flag: number) => boolean): boolean =>
  group === MAP_GROUP && map === MAP_ISLAND_CAVE && has(FLAG_TEMP_STARTED) && !has(FLAG_REGICE_PUZZLE) && !has(FLAG_TEMP_FAILED)

// Chambre scellée : Wailord en tête d'équipe et Relicanth en queue (numéros nationaux)
export const WAILORD = 321
export const RELICANTH = 369
export function wailordFirstRelicanthLast(party: { species: number; egg?: boolean }[]): boolean {
  const live = party.filter((p) => p.species > 0)
  return live.length > 0 && !live[0].egg && live[0].species === WAILORD && !live[live.length - 1].egg && live[live.length - 1].species === RELICANTH
}
