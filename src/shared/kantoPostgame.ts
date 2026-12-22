// Specials d'après la Ligue propres à Rouge Feu / Vert Feuille.
export const IS_NATIONAL_DEX = 403 // IsNational{#Dex}Enabled : VRAI si le dex national est débloqué
export const SET_POSTGAME_FLAGS = 410 // SetPostgameFlags : options de liaison, rien à faire chez nous

// Île 6, Vallée Ruine : porte en braille de la Grotte à Points, ouverte en utilisant Coupe devant elle (aucun script).
// La case à changer est lue dans le script de chargement de la carte, qui la rouvre quand le drapeau est posé.
export const FLAG_CUT_BRAILLE_DOOR = 0x2e3
export const CUT_MOVE_NUM = 15

export interface CutDoor {
  x: number
  y: number
  id: number
  impassable: number
}

type Scripts = Record<string, (string | number)[][]>

export function cutBrailleDoor(scripts: Scripts, load: number): CutDoor | null {
  const at = (ptr: number): (string | number)[][] => scripts[String(ptr - 0x08000000)] ?? []
  const code = load ? at(load) : []
  for (let i = 0; i + 1 < code.length; i++) {
    if (code[i][0] !== 'checkflag' || code[i][1] !== FLAG_CUT_BRAILLE_DOOR || code[i + 1][0] !== 'call_if') continue
    const set = at(Number(code[i + 1][2])).find((ins) => ins[0] === 'setmetatile')
    if (set) return { x: Number(set[1]), y: Number(set[2]), id: Number(set[3]), impassable: Number(set[4]) }
  }
  return null
}

// Le joueur est juste sous la porte, tourné vers elle, et ne l'a pas encore ouverte
export function cutOpensHere(door: CutDoor, x: number, y: number, facing: string, flags: readonly number[]): boolean {
  return !flags.includes(FLAG_CUT_BRAILLE_DOOR) && facing === 'up' && x === door.x && y === door.y + 1
}
